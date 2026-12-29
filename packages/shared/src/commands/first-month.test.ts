// `month.begin` and its undo (owner round 4, Task E2), on the spec's worked
// example (first-month.testkit.ts) as records: a setup at its last step, and
// an old setup restarted.
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { MonthBegin } from "../api/setup";
import type { Group } from "../domain/groups";
import type { Pot } from "../domain/pots";
import {
  addDays,
  type Cents,
  diffDays,
  type Id,
  type MonthKey,
} from "../domain/primitives";
import { closePreview } from "../engine/close";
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

/** What the month has available: the tests follow the money, whatever _Courses_ still plans. */
const left = (s: Ledger, month: MonthKey = DEC) =>
  monthSummaryOf(s.state, month, s.today)?.figures.leftToSpend;

/** Confirms, checks the step's figure (`shown`) is Home's, and gives what is available. */
function begin(s: Ledger, over: Partial<MonthBegin> = {}) {
  const body = draft(s, over);
  const preview = beginResult(s.state, body, s.fork(s.deviceId).ctx());
  const { start } = s.ok({ type: "month.begin", body });
  expect(monthSummaryOf(s.state, DEC, s.today)?.figures.forecast).toBe(
    preview.left,
  );
  return { start, left: left(s) as Cents, shown: preview.left };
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

    const { start, left: figure, shown } = begin(s);
    expect(figure).toBe(108400);
    // − Courses, 300 € × 21 ÷ 31 days from the 15th: 203 €.
    expect(shown).toBe(88100);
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

  it("an account typed twice, deleted: its money leaves the opening, and comes back with it", () => {
    const s = inSetup();
    begin(s);
    const forecast = () =>
      monthSummaryOf(s.state, DEC, s.today)?.figures.forecast;
    s.ok({ type: "account.delete", id: ID.especes });
    expect(firstMonthRecord(s.state)?.opening).toBe(115000);
    expect(left(s)).toBe(103400);
    expect(forecast()).toBe(83100);
    s.ok({ type: "account.restore", id: ID.especes });
    expect(firstMonthRecord(s.state)?.opening).toBe(120000);
    expect(left(s)).toBe(108400);
    // Archived since, it is in the opening all the same.
    s.ok({ type: "account.archive", id: ID.especes });
    s.ok({ type: "account.delete", id: ID.especes });
    expect(left(s)).toBe(103400);
    s.ok({ type: "account.restore", id: ID.especes });
    // Restored twice, it counts once.
    s.ok({ type: "account.restore", id: ID.especes });
    expect(left(s)).toBe(108400);
  });

  it("deleted once the first month is closed, its money leaves the budget too", () => {
    const opening = (s: Ledger) => firstMonthRecord(s.state)?.opening;
    const january = (s: Ledger) =>
      monthSummaryOf(s.state, JAN, s.today)?.figures.leftToSpend ?? 0;
    const closed = () => {
      const s = inSetup();
      begin(s);
      s.at(d("2027-01-05"));
      const { close } = s.ok({
        type: "month.close",
        month: DEC,
        body: { leftoverChoice: { kind: "carry" } },
      });
      return { s, close };
    };
    const { s, close } = closed();
    const before = january(s);
    s.ok({ type: "account.delete", id: ID.especes });
    expect(january(s)).toBe(before - 5000);
    // What the close wrote stays as it was.
    expect(s.state.get("monthClose", close.id)?.snapshot).toEqual(
      close.snapshot,
    );
    s.ok({ type: "account.restore", id: ID.especes });
    expect(january(s)).toBe(before);
    // Reopened in between, either way round.
    s.ok({ type: "account.delete", id: ID.especes });
    s.ok({ type: "month.reopen", month: DEC });
    expect(opening(s)).toBe(115000);
    s.ok({ type: "account.restore", id: ID.especes });
    expect(opening(s)).toBe(120000);
  });

  it("deleted before the start, its undo adds nothing the opening never held", () => {
    const s = inSetup();
    s.ok({ type: "account.delete", id: ID.especes });
    begin(s, { balances: [{ accountId: ID.courant, balance: 115000 }] });
    expect(firstMonthRecord(s.state)?.opening).toBe(115000);
    s.ok({ type: "account.restore", id: ID.especes });
    expect(firstMonthRecord(s.state)?.opening).toBe(115000);
  });

  it("an account the opening never held leaves it as it is", () => {
    const s = inSetup();
    begin(s);
    const add = (kind: "cash" | "savings") =>
      s.ok({
        type: "account.create",
        body: {
          name: "En double",
          kind,
          startingBalance: 7000,
          startingDate: s.today,
        },
      }).id;
    for (const id of [add("cash"), add("savings")]) {
      s.ok({ type: "account.delete", id });
      expect(firstMonthRecord(s.state)?.opening).toBe(120000);
      s.ok({ type: "account.restore", id });
      expect(firstMonthRecord(s.state)?.opening).toBe(120000);
    }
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

describe("automatic lines before setup is done", () => {
  /** On the 20th, Téléphone's day, with the line just made automatic. */
  const dueToday = () => {
    const s = inSetup("2026-12-20");
    s.edit("line", ID.telephone, { automatic: true });
    return s;
  };
  const post = (s: Ledger) => s.ok({ type: "automatic.materialize" }).logged;

  it("due today, one waits for the last step: listed there, in no balance, then logged once if ticked", () => {
    const s = dueToday();
    expect(post(s)).toBe(0);
    expect(s.state.all("transaction")).toEqual([]);
    const step = beginPreview(s.state, s.today, "");
    expect(step.accounts[0]?.balance).toBe(115000);
    expect(step.lines[0]).toMatchObject({
      lineId: ID.telephone,
      dueToday: true,
      ticked: false,
    });
    const { start, left: figure } = begin(s, {
      kept: [ID.telephone, ID.epargne],
    });
    expect(start.held).toEqual([]);
    expect([post(s), post(s)]).toEqual([1, 0]);
    expect(s.state.all("transaction")).toMatchObject([
      { lineId: ID.telephone, date: "2026-12-20", beforePocket: false },
    ]);
    expect(s.accountBalance(ID.courant)).toBe(115000 - 1600);
    expect(left(s)).toBe(figure);
  });

  it("taken before the balance was typed and left unticked, it counts once", () => {
    const s = dueToday();
    post(s);
    begin(s, { ...typed(113400), kept: [ID.epargne] });
    expect(post(s)).toBe(0);
    expect(s.accountBalance(ID.courant)).toBe(113400);
  });

  it("nothing due before the start day is logged once a setup left halfway ends", () => {
    const s = inSetup("2026-12-06");
    s.edit("line", ID.loyer, { automatic: true });
    expect(post(s)).toBe(0);
    s.at(d("2026-12-15"));
    expect(post(s)).toBe(0);
    begin(s);
    expect(post(s)).toBe(0);
    expect(s.accountBalance(ID.courant)).toBe(115000);
  });

  it("an entry an older app logged during setup stays, in the balance typed, and isn't logged again", () => {
    const s = dueToday();
    expect(s.materialize()).toBe(1);
    expect(post(s)).toBe(0);
    const [entry] = s.state.all("transaction");
    const { start } = begin(s, typed(113400));
    expect(start.held).toEqual([entry?.id]);
    expect(post(s)).toBe(0);
    expect(s.accountBalance(ID.courant)).toBe(113400);
    expect(left(s)).toBe(113400 + 5000 - 10000);
  });

  it("no settings yet (a pull cut short): nothing is logged", () => {
    const s = dueToday();
    s.drop("settings", SETTINGS);
    expect(post(s)).toBe(0);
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
    // Their rows settle them.
    expect(start.passed).toEqual([]);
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
    const figure = left(s) as number;
    const jan = left(s, JAN) as number;
    const balance = s.accountBalance(ID.courant);
    for (const [over, paid] of [
      [{ lineId: ID.courses }, 0],
      // Janvier's payment is made: no longer to come.
      [{ lineId: ID.telephone, countsFor: JAN }, 1600],
      [{ lineId: null, countsFor: JAN }, 0],
    ] as const) {
      upsert(s, entry.id, "2026-12-20", { amount: 1600, ...over });
      // Décembre's is to come again, as with no restart.
      expect(left(s)).toBe(figure - 1600);
      expect(left(s, JAN)).toBe(jan + paid);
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

describe("a payment the opening holds, moved to another month", () => {
  const SALARY = { type: "income", amount: 240000, lineId: ID.salaire };
  /** The same old setup twice: restarted once `prepare` ran, and not. */
  const both = (prepare: (s: Ledger) => void, kept?: Id[]) => {
    const s = oldSetup();
    prepare(s);
    const plain = s.fork(DEVICE_B);
    begin(s, kept ? { kept } : {});
    return { s, plain, each: [s, plain] };
  };
  const sameBalances = (s: Ledger, plain: Ledger) =>
    expect([ID.courant, ID.especes].map((id) => s.accountBalance(id))).toEqual(
      [ID.courant, ID.especes].map((id) => plain.accountBalance(id)),
    );
  const automatic = (s: Ledger, ...ids: Id[]) => {
    for (const id of ids) s.edit("line", id, { automatic: true });
  };

  it("an automatic salary: janvier neither plans nor logs it, and moved back it does", () => {
    for (const back of [false, true]) {
      const { s, plain, each } = both((w) => {
        automatic(w, ID.salaire);
        w.at(d("2026-12-31"));
        upsert(w, tx(3), "2026-12-31", { ...SALARY, countsFor: DEC });
      });
      const [dec, jan] = [left(s) as number, left(s, JAN) as number];
      for (const w of each) {
        upsert(w, tx(3), "2026-12-31", { ...SALARY, countsFor: JAN });
      }
      expect(item(s, ID.salaire, JAN)).toBeUndefined();
      expect([left(s), left(s, JAN)]).toEqual([dec, jan - 240000]);
      if (back) {
        for (const w of each) {
          upsert(w, tx(3), "2026-12-31", { ...SALARY, countsFor: DEC });
        }
        expect(item(s, ID.salaire, JAN)?.status).toBe("upcoming");
        expect([left(s), left(s, JAN)]).toEqual([dec, jan]);
      }
      for (const w of each) {
        w.at(d("2027-01-05"));
        expect(w.materialize()).toBe(back ? 1 : 0);
        // And never later.
        w.at(d("2027-01-20"));
        expect(w.materialize()).toBe(0);
      }
      sameBalances(s, plain);
      // Février is as usual.
      s.at(d("2027-02-05"));
      expect(s.materialize()).toBe(1);
    }
  });

  it("an automatic bill's own entry, whichever month it moves to", () => {
    const FEB = "2027-02" as MonthKey;
    for (const month of [JAN, FEB]) {
      const { s, plain, each } = both((w) => {
        automatic(w, ID.telephone);
        w.at(d("2026-12-20"));
        w.materialize();
        w.at(d("2026-12-22"));
      });
      const entry = s.state
        .all("transaction")
        .find((t) => t.source === "automatic");
      if (!entry) throw new Error("not logged");
      const jan = left(s, JAN) as number;
      for (const w of each) {
        upsert(w, entry.id, "2026-12-20", {
          amount: 1600,
          lineId: ID.telephone,
          countsFor: month,
        });
      }
      expect(item(s, ID.telephone, month)).toBeUndefined();
      expect(left(s, JAN)).toBe(month === JAN ? jan + 1600 : jan);
      for (const w of each) {
        w.at(d("2027-02-20"));
        expect(w.materialize()).toBe(1);
      }
      sameBalances(s, plain);
    }
  });

  it("a line to validate by hand isn't due, after its date is corrected too", () => {
    const { s, plain, each } = both(() => {});
    const jan = left(s, JAN) as number;
    for (const w of each) {
      w.at(d("2027-01-06"));
      upsert(w, tx(2), "2027-01-05", { amount: 78000, lineId: ID.loyer });
      expect(w.tx(tx(2))?.countsFor).toBe(JAN);
      // Saved again, it stays there.
      upsert(w, tx(2), "2027-01-05", { amount: 78000, lineId: ID.loyer });
      expect(w.tx(tx(2))?.countsFor).toBe(JAN);
    }
    expect(item(s, ID.loyer, JAN)).toBeUndefined();
    expect(left(s, JAN)).toBe(jan + 78000);
    sameBalances(s, plain);
  });

  it("an account's new month start moves it, and gives it back", () => {
    const { s, plain, each } = both((w) => {
      w.put(
        fixtureRecord(
          "line",
          line({
            id: ID.extra,
            name: "Cantine",
            kind: "bill",
            amount: 4000,
            dueDay: 3,
            automatic: true,
            defaultAccountId: ID.especes,
          }),
        ),
      );
      w.at(d("2027-01-03"));
      w.materialize();
      expect(w.accountBalance(ID.especes)).toBe(1000);
    });
    const month = (w: Ledger, startDay: number | null) =>
      w.ok({ type: "account.monthStart", id: ID.especes, body: { startDay } });
    for (const w of each) month(w, 2);
    const entry = s.state.all("transaction").find((t) => t.lineId === ID.extra);
    expect(entry?.countsFor).toBe(JAN);
    expect(item(s, ID.extra, JAN)).toBeUndefined();
    for (const w of each) {
      w.ok({ type: "automatic.materialize" });
      month(w, null);
      w.ok({ type: "automatic.materialize" });
      w.at(d("2027-01-04"));
      w.ok({ type: "automatic.materialize" });
    }
    sameBalances(s, plain);
    for (const w of each) {
      w.at(d("2027-02-03"));
      w.ok({ type: "automatic.materialize" });
    }
    sameBalances(s, plain);
    expect(s.accountBalance(ID.especes)).toBe(-3000);
  });

  it("a line paid in décembre is planned in janvier once its account starts earlier", () => {
    const { s, plain, each } = both((w) => {
      w.edit("line", ID.telephone, {
        automatic: true,
        defaultAccountId: ID.especes,
      });
      w.at(d("2027-01-03"));
      w.materialize();
    });
    for (const w of each) {
      w.ok({
        type: "account.monthStart",
        id: ID.especes,
        body: { startDay: 2 },
      });
    }
    expect(item(s, ID.telephone, JAN)?.planned).toBe(1600);
    for (const w of each) {
      w.at(d("2027-01-20"));
      w.ok({ type: "automatic.materialize" });
    }
    sameBalances(s, plain);
    expect(s.accountBalance(ID.especes)).toBe(5000 - 3200);
  });

  it("deleted there, the payment is to come again, never logged alone", () => {
    const { s, plain, each } = both((w) => {
      automatic(w, ID.salaire);
      w.at(d("2026-12-31"));
      upsert(w, tx(3), "2026-12-31", { ...SALARY, countsFor: DEC });
    });
    const jan = left(s, JAN);
    for (const w of each) {
      upsert(w, tx(3), "2026-12-31", { ...SALARY, countsFor: JAN });
      w.ok({ type: "transaction.delete", id: tx(3) });
      w.at(d("2027-01-05"));
      expect(w.materialize()).toBe(0);
      expect(item(w, ID.salaire, JAN)).toMatchObject({
        status: "due",
        automatic: false,
      });
    }
    expect(left(s, JAN)).toBe(jan);
    sameBalances(s, plain);
  });

  it("one deleted before the restart wasn't in the balances: restored, it counts", () => {
    const { s } = both((w) => {
      upsert(w, tx(3), "2026-12-15", { amount: 1600, lineId: ID.telephone });
      w.ok({ type: "transaction.delete", id: tx(3) });
    });
    const figure = left(s) as number;
    const balance = s.accountBalance(ID.courant);
    s.ok({ type: "transaction.restore", id: tx(3) });
    expect(s.accountBalance(ID.courant)).toBe(balance - 1600);
    expect(item(s, ID.telephone)).toMatchObject({ status: "settled" });
    // Planned before, paid now.
    expect(left(s)).toBe(figure);
  });

  it("two devices agree, one moving the row, the other restarting", () => {
    const a = oldSetup();
    automatic(a, ID.salaire);
    a.at(d("2026-12-31"));
    upsert(a, tx(3), "2026-12-31", { ...SALARY, countsFor: DEC });
    const b = a.fork(DEVICE_B);
    b.ctx();
    begin(a);
    Ledger.sync(a, b);
    upsert(b, tx(3), "2026-12-31", { ...SALARY, countsFor: JAN });
    Ledger.sync(a, b);
    const balance = a.accountBalance(ID.courant);
    for (const s of [a, b]) {
      s.at(d("2027-01-05"));
      expect(s.materialize()).toBe(0);
      expect(s.accountBalance(ID.courant)).toBe(balance);
      expect(left(s, JAN)).toBe(-78000 - 1600 - 10000);
    }
  });

  it("what settles a month is never exported nor stored", () => {
    const { s } = both(() => {});
    upsert(s, tx(2), "2026-12-15", {
      amount: 78000,
      lineId: ID.loyer,
      countsFor: JAN,
    });
    expect(s.rules()[0]?.paid).toContainEqual({
      lineId: ID.loyer,
      month: JAN,
    });
    const json = exportDataFrom(s.state);
    expect(json.rules[0]).not.toHaveProperty("paid");
    const other = new Ledger([], { today: s.today });
    other.apply(importLegacy(json, other.ctx()), STAMP);
    expect(other.rules()).toEqual(s.rules());
  });
});

describe("the lines of the step are the month's", () => {
  it("one whose account is in janvier already isn't listed: ticked, it changed nothing", () => {
    const s = inSetup("2027-01-03");
    s.edit("account", ID.especes, {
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
          dueDay: 4,
          defaultAccountId: ID.especes,
        }),
      ),
    );
    expect(beginPreview(s.state, s.today, "").lines).toEqual([]);
    expect(begin(s).left).toBe(120000);
    expect(item(s, ID.extra, JAN)?.planned).toBe(1600);
  });

  it("one whose account is later than the budget is listed, and the figure is their sum", () => {
    // Espèces from the 10th: on 6 December it is still in novembre.
    const s = inSetup("2026-12-06");
    s.edit("account", ID.especes, {
      monthStart: [{ fromMonth: DEC, startDay: 10 }],
    });
    for (const [n, dueDay] of [
      [1, 7],
      [2, 22],
    ] as const) {
      s.put(
        fixtureRecord(
          "line",
          line({
            id: tx(50 + n),
            name: `Espèces ${dueDay}`,
            kind: "bill",
            amount: 1000 * n,
            dueDay,
            defaultAccountId: ID.especes,
          }),
        ),
      );
    }
    const step = beginPreview(s.state, s.today, "");
    expect(step.lines.map((l) => l.dueDate)).toEqual([
      "2026-12-20",
      "2026-12-22",
      "2026-12-28",
      "2027-01-07",
    ]);
    const all = step.lines.map((l) => l.lineId);
    const total = step.lines.reduce((sum, l) => sum + l.amount, 0);
    expect(begin(s.fork(DEVICE_A), { kept: all }).left).toBe(120000 - total);
    expect(
      begin(s.fork(DEVICE_A), {
        kept: all,
        amounts: [{ lineId: tx(52), amount: 2500 }],
      }).left,
    ).toBe(120000 - total - 500);
    const none = s.fork(DEVICE_A);
    expect(begin(none, { kept: [] }).left).toBe(120000);
  });
});

describe("a due item validated with a date before the start", () => {
  it("is settled, the balance unchanged; its row deleted, it is due again", () => {
    for (const automatic of [false, true]) {
      const s = inSetup();
      begin(s);
      s.at(d("2026-12-21"));
      expect(item(s, ID.telephone)?.status).toBe("due");
      s.edit("line", ID.telephone, { automatic });
      s.ok({
        type: "due.validate",
        body: {
          lineId: ID.telephone,
          month: DEC,
          amount: 1600,
          accountId: ID.courant,
          date: d("2026-12-14"),
          transactionId: tx(1),
        },
      });
      expect(item(s, ID.telephone)).toBeUndefined();
      expect([left(s), s.accountBalance(ID.courant)]).toEqual([110000, 115000]);
      expect(s.materialize()).toBe(0);
      expect(item(s, ID.telephone, JAN)?.planned).toBe(1600);
      s.ok({ type: "transaction.delete", id: tx(1) });
      expect(item(s, ID.telephone)?.status).toBe("due");
      expect(s.materialize()).toBe(0);
      expect([left(s), s.accountBalance(ID.courant)]).toEqual([108400, 115000]);
    }
  });
});

describe("an automatic entry logged after the start, on a line already paid then", () => {
  it("moved into the first month, it counts there as a row typed by hand", () => {
    const move = (s: Ledger, lineId: Id, over: Record<string, unknown>) => {
      const entry = s.state
        .all("transaction")
        .find((t) => t.source === "automatic" && t.lineId === lineId);
      if (!entry) throw new Error("not logged");
      upsert(s, entry.id, entry.date, { lineId, countsFor: DEC, ...over });
    };
    const rent = oldSetup();
    rent.edit("line", ID.loyer, { automatic: true });
    expect(begin(rent).left).toBe(26400);
    rent.at(d("2027-01-05"));
    expect(rent.materialize()).toBe(1);
    move(rent, ID.loyer, { amount: 78000 });
    expect(left(rent)).toBe(-51600);

    const salary = oldSetup();
    salary.edit("line", ID.salaire, { automatic: true });
    begin(salary);
    salary.at(d("2027-01-05"));
    salary.materialize();
    move(salary, ID.salaire, { type: "income", amount: 240000 });
    expect(left(salary)).toBe(26400 + 240000);

    const fresh = inSetup();
    fresh.edit("line", ID.telephone, { automatic: true });
    expect(begin(fresh, { kept: [ID.epargne] }).left).toBe(110000);
    fresh.at(d("2027-01-20"));
    expect(fresh.materialize()).toBe(1);
    move(fresh, ID.telephone, { amount: 1600 });
    expect(left(fresh)).toBe(108400);
  });
});

describe("a line left unticked", () => {
  it("is never logged, its account's next month taking its day since", () => {
    const s = inSetup("2026-12-28");
    s.put(
      fixtureRecord(
        "line",
        line({
          id: ID.extra,
          name: "Cantine",
          kind: "bill",
          amount: 4000,
          dueDay: 3,
          automatic: true,
          defaultAccountId: ID.especes,
        }),
      ),
    );
    begin(s, { kept: [] });
    s.ok({
      type: "account.monthStart",
      id: ID.especes,
      body: { startDay: 2 },
    });
    s.at(d("2027-01-03"));
    s.ok({ type: "automatic.materialize" });
    expect(s.accountBalance(ID.especes)).toBe(5000);
    s.at(d("2027-02-03"));
    s.ok({ type: "automatic.materialize" });
    expect(s.accountBalance(ID.especes)).toBe(1000);
  });
});

describe("another line's entry put on a line left unticked", () => {
  it("counts: it isn't the payment the balances held", () => {
    const s = inSetup();
    s.edit("line", ID.epargne, { kind: "bill", potId: null, automatic: true });
    begin(s, { kept: [ID.epargne] });
    s.at(d("2026-12-28"));
    expect(s.materialize()).toBe(1);
    const [entry] = s.state.all("transaction");
    if (!entry) throw new Error("not logged");
    upsert(s, entry.id, "2026-12-28", { amount: 10000, lineId: ID.telephone });
    expect(s.accountBalance(ID.courant)).toBe(105000);
    // Épargne is to come again.
    expect(left(s)).toBe(120000 - 10000 - 10000);
  });
});

describe("a line paid before the restart", () => {
  const paidEarly = () => {
    const s = oldSetup();
    s.edit("line", ID.telephone, { automatic: true });
    s.at(d("2026-12-16"));
    const row = { amount: 1600, lineId: ID.telephone };
    upsert(s, tx(3), "2026-12-16", { ...row, countsFor: DEC });
    const plain = s.fork(DEVICE_B);
    const { start, left: figure } = begin(s);
    expect(start.passed).toEqual([]);
    expect(item(s, ID.telephone)).toBeUndefined();
    return { s, plain, row, figure };
  };

  it("moved to janvier, it settles janvier only", () => {
    const { s, plain, row, figure } = paidEarly();
    for (const w of [s, plain]) {
      upsert(w, tx(3), "2026-12-16", { ...row, countsFor: JAN });
    }
    expect(item(s, ID.telephone)?.status).toBe("upcoming");
    expect(left(s)).toBe(figure - 1600);
    for (const w of [s, plain]) {
      w.at(d("2026-12-20"));
      expect(w.materialize()).toBe(1);
      w.at(d("2027-01-04"));
      expect(w.materialize()).toBe(0);
      w.at(d("2027-01-20"));
      expect(w.materialize()).toBe(0);
      expect(w.accountBalance(ID.courant)).toBe(29800);
    }
  });

  it("deleted, it is to come again, never logged alone", () => {
    const { s, figure } = paidEarly();
    s.ok({ type: "transaction.delete", id: tx(3) });
    s.at(d("2026-12-20"));
    expect(s.materialize()).toBe(0);
    expect(item(s, ID.telephone)).toMatchObject({
      status: "due",
      automatic: false,
    });
    expect(left(s)).toBe(figure - 1600);
  });
});

describe("a row deleted before the restart, whose money the balances hold anyway", () => {
  it("dated before its account's first day, restored it counts nowhere", () => {
    const s = oldSetup();
    upsert(s, tx(3), "2026-12-10");
    const balance = s.accountBalance(ID.courant);
    s.ok({ type: "transaction.delete", id: tx(3) });
    begin(s);
    s.ok({ type: "transaction.restore", id: tx(3) });
    expect(s.accountBalance(ID.courant)).toBe(balance);
    expect(left(s)).toBe(26400);
  });

  it("a before-Pocket salary of janvier, restored, settles janvier once", () => {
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
    s.ok({ type: "transaction.delete", id: tx(4) });
    expect(begin(s, typed(355000)).left).toBe(360000);
    s.ok({ type: "transaction.restore", id: tx(4) });
    expect(left(s)).toBe(360000);
    expect(item(s, ID.salaire, JAN)).toBeUndefined();
    expect(left(s, JAN)).toBe(-78000 - 1600 - 10000);
  });
});

describe("the undo, after rows typed with a day before the restart", () => {
  it("they count as if the restart never was", () => {
    const write = (s: Ledger) => {
      upsert(s, tx(3), "2026-12-17");
      upsert(s, tx(4), "2026-12-18", { amount: 3000, paidFromPotId: ID.pot });
      upsert(s, tx(5), "2026-12-18", { amount: 700 });
      s.ok({ type: "transaction.delete", id: tx(5) });
      s.ok({
        type: "due.validate",
        body: {
          lineId: ID.telephone,
          month: DEC,
          amount: 1600,
          accountId: ID.especes,
          date: d("2026-12-19"),
          transactionId: tx(6),
        },
      });
    };
    const s = oldSetup();
    s.at(d("2026-12-20"));
    const plain = s.fork(DEVICE_B);
    begin(s);
    write(s);
    write(plain);
    expect(s.accountBalance(ID.courant)).toBe(33000);
    s.ok({ type: "month.undoRestart" });
    for (const w of [s, plain]) {
      w.ok({ type: "transaction.restore", id: tx(5) });
      w.ok({ type: "transaction.delete", id: tx(5) });
    }
    const read = (w: Ledger) => ({
      balances: [ID.courant, ID.especes].map((id) => w.accountBalance(id)),
      pot: w.potBalance(ID.pot),
      repays: w.repaysOf(tx(4)).map((p) => [p.amount, p.deletedAt]),
      left: [left(w), left(w, JAN)],
      early: w.state
        .all("transaction")
        .filter((t) => t.beforePocket)
        .map((t) => t.lineId),
    });
    expect(read(s)).toEqual(read(plain));
    expect(read(s)).toMatchObject({
      balances: [33000 - 5000 - 3000, 3400],
      early: [ID.salaire],
    });
  });

  it("the 50 € of the 17th: 280 €", () => {
    const s = oldSetup();
    s.at(d("2026-12-20"));
    begin(s);
    upsert(s, tx(3), "2026-12-17");
    expect(s.accountBalance(ID.courant)).toBe(33000);
    s.ok({ type: "month.undoRestart" });
    expect(s.accountBalance(ID.courant)).toBe(28000);
  });
});

describe("the months' actual figures add up to the accounts", () => {
  // Opening, then every row counted once, whatever is done after a restart.
  const FEB = "2027-02" as MonthKey;
  const MAR = "2027-03" as MonthKey;
  const LINE_OF = [null, ID.courses, ID.loyer, ID.telephone, ID.extra];
  const DAYS = ["2026-12-15", "2026-12-18", "2026-12-28", "2027-01-03"];
  const op = fc.record({
    kind: fc.constantFrom("type", "type", "edit", "edit", "start", "later"),
    n: fc.nat(1000),
    day: fc.nat(40),
    month: fc.constantFrom(null, DEC, JAN, FEB),
    line: fc.constantFrom(...LINE_OF),
    type: fc.constantFrom("expense", "expense", "refund", "income"),
    account: fc.constantFrom(ID.courant, ID.especes),
    amount: fc.integer({ min: 1, max: 90000 }),
    startDay: fc.constantFrom(null, 2, 10, 28),
  });
  type Op = typeof op extends fc.Arbitrary<infer T> ? T : never;

  const actual = (s: Ledger) =>
    [DEC, JAN, FEB, MAR].reduce(
      (sum, month) => sum + closePreview(s.input(month), []).leftToSpend,
      0,
    );
  const apply = (s: Ledger, o: Op, id: Id) => {
    if (o.kind === "later") {
      const next = addDays(s.today, 1 + (o.n % 12));
      if (next < "2027-02-20") s.at(next);
      s.ok({ type: "automatic.materialize" });
      return;
    }
    if (o.kind === "start") {
      s.ok({
        type: "account.monthStart",
        id: o.account,
        body: { startDay: o.startDay },
      });
      return;
    }
    // Any day from the accounts' first one to today: before the start too.
    const span = diffDays(d("2026-12-15"), s.today) + 1;
    const date = addDays(d("2026-12-15"), o.day % span);
    if (o.kind === "type") {
      const income = o.type === "income";
      const lineId = income ? ID.salaire : o.line;
      upsert(s, id, date, {
        type: o.type,
        amount: o.amount,
        accountId: o.account,
        lineId,
        countsFor: o.month,
      });
      return;
    }
    // An edit: day, month and line, never what the row is worth.
    const rows = s.state
      .all("transaction")
      .filter((t) => ["expense", "refund", "income"].includes(t.type))
      // Setup's own salary can't change its day, and a row dated before its
      // account's first day, which never moved it, would once corrected (a
      // known limit, in the plan).
      .filter((t) => t.date >= "2026-12-15")
      .filter((t) => t.createdAt !== "2026-12-15T16:42:00.000Z");
    const t = rows[o.n % Math.max(rows.length, 1)];
    if (!t) return;
    const out = s.run({
      type: "transaction.upsert",
      id: t.id,
      body: {
        type: t.type,
        amount: t.amount,
        date,
        accountId: t.accountId,
        lineId: t.type === "income" ? ID.salaire : o.line,
        countsFor: o.month,
      },
    });
    // The one refusal: the line has that automatic entry already.
    if ("error" in out) expect(out.error).toBe("conflict");
  };

  it("over random moves, late rows, refunds, month starts and automatic entries", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...DAYS),
        fc.array(op, { maxLength: 4 }),
        fc.array(op, { minLength: 1, maxLength: 9 }),
        (day, before, after) => {
          const s = oldSetup();
          for (const id of [ID.salaire, ID.loyer, ID.telephone]) {
            s.edit("line", id, { automatic: true });
          }
          s.put(
            fixtureRecord(
              "line",
              line({
                id: ID.extra,
                name: "Cantine",
                kind: "bill",
                amount: 4000,
                dueDay: 3,
                automatic: true,
                defaultAccountId: ID.especes,
              }),
            ),
          );
          let n = 100;
          for (const o of before) apply(s, o, tx(n++));
          if (s.today < day) s.at(d(day));
          s.ok({ type: "automatic.materialize" });
          if (!canRestart(s.state, s.today)) return;
          const lines = beginPreview(s.state, s.today, "").lines;
          begin(s, {
            ...typed(150000, 20000),
            kept: lines.filter((_, i) => i % 2 === 0).map((l) => l.lineId),
          });
          const same = () =>
            expect(actual(s)).toBe(
              s.accountBalance(ID.courant) + s.accountBalance(ID.especes),
            );
          same();
          for (const o of after) {
            apply(s, o, tx(n++));
            same();
          }
        },
      ),
      { seed: 20261215, numRuns: 200 },
    );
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
