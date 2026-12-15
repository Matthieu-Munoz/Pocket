// Home, a line's header and the close with an account on a month of its own
// (owner round 3, design §4, M4): the budget's figures stay the budget
// month's, a line shows the month its account is in, and a month closes once
// it is over for every active account.
import { describe, expect, it } from "vitest";
import { ledgerCalendar } from "../commands/late-changes";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { monthOverAfter } from "../engine/account-months";
import { exampleIds as X } from "../fixtures/example-world";
import { ownMonthExpense, ownMonthWorld } from "../fixtures/own-month";
import { monthToClose } from "../ui/close";
import { heroView } from "../ui/home";
import { checkInReviewOf } from "./checkin";
import { closeBundle, closePreviewOf } from "./close";
import { homeBundle } from "./home";
import { lineHeaderBundle } from "./line-header";
import { closesOf } from "./rows";
import { listMonthsOf, monthSummaryOf } from "./services";
import { rulesOf } from "./support";
import { TestStore } from "./testing";

const d = (date: string) => date as IsoDate;
const NOV = "2026-11" as MonthKey;
const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const COURSES = X.lines.courses;
const TITRES = X.lines.titresRestaurant;
const CARD = X.accounts.carteTitresRestaurant;
const THIRD = d("2027-01-03");

function store(
  startDay: number | null,
  today: IsoDate,
  rows: ReturnType<typeof ownMonthExpense>[] = [],
) {
  const world = ownMonthWorld(startDay);
  return new TestStore(
    { ...world, transactions: [...world.transactions, ...rows] },
    today,
  );
}
const summary = (s: TestStore, month: MonthKey, today: IsoDate) => {
  const read = monthSummaryOf(s.state, month, today);
  if (!read) throw new Error("no month");
  return read;
};
const onCourses = (amount = 2000, date = THIRD) =>
  ownMonthExpense({ date, amount });
const calendarOf = (s: TestStore) => ledgerCalendar(s.state, rulesOf(s.state));

describe("monthSummaryOf on 3 January, the vouchers on the 2nd", () => {
  it("Courses shows janvier, its 4 Wednesdays and its row; the others décembre", () => {
    const s = summary(store(2, THIRD, [onCourses()]), DEC, THIRD);
    expect(s.current).toBe(true);
    expect(s.lines.find((l) => l.lineId === COURSES)).toMatchObject({
      month: JAN,
      planned: 14000,
      spent: 2000,
    });
    expect(
      s.lines.filter((l) => l.lineId !== COURSES).map((l) => l.month),
    ).toEqual(s.lines.slice(1).map(() => DEC));
  });

  it("due holds Titres-restaurant of janvier, and a décembre one still to validate", () => {
    const titres = (s: TestStore) =>
      summary(s, DEC, THIRD)
        .due.filter((i) => i.lineId === TITRES)
        .map((i) => [i.month, i.dueDate, i.status]);
    const s = store(2, THIRD);
    expect(titres(s)).toEqual([[JAN, "2027-01-02", "due"]]);
    const settled = s
      .all("transaction")
      .find((t) => t.lineId === TITRES && t.date >= "2026-12-01");
    if (!settled) throw new Error("no row");
    s.put("transaction", { ...settled, lineId: null });
    expect(titres(s)).toEqual([
      [DEC, "2026-12-02", "due"],
      [JAN, "2027-01-02", "due"],
    ]);
  });

  it("the figures are décembre's, without the January rows", () => {
    const without = summary(store(2, THIRD), DEC, THIRD).figures;
    const s = summary(store(2, THIRD, [onCourses(9000)]), DEC, THIRD);
    expect(s.figures).toEqual(without);
    expect(s.range.end).toBe("2027-01-04");
  });

  it("novembre, a past month, returns novembre's lines only", () => {
    const s = summary(store(2, THIRD, [onCourses()]), NOV, THIRD);
    expect(new Set(s.lines.map((l) => l.month))).toEqual(new Set([NOV]));
    expect(new Set(s.due.map((i) => i.month))).toEqual(new Set([NOV]));
    expect(s.monthLines).toBeUndefined();
  });

  it("no account setting: nothing more than today", () => {
    const s = summary(store(null, THIRD, [onCourses()]), DEC, THIRD);
    expect(new Set(s.lines.map((l) => l.month))).toEqual(new Set([DEC]));
    expect("monthLines" in s).toBe(false);
  });
});

describe("the hero and the moves", () => {
  // 3 January: Courses 200 € over in décembre; janvier 210 € over 140 €.
  const s = store(2, THIRD, [
    onCourses(40000, d("2026-12-30")),
    onCourses(21000),
    ownMonthExpense({
      date: d("2026-12-29"),
      amount: 90000,
      lineId: X.lines.coiffeur,
    }),
  ]);
  const home = homeBundle(s.state, { today: THIRD });
  if (home.kind !== "month") throw new Error("setup");

  it("the hero's contributor is over in décembre, not in janvier", () => {
    const dec = home.summary.monthLines?.find((l) => l.lineId === COURSES);
    expect(dec).toMatchObject({ month: DEC, planned: 17500 });
    const named = heroView({
      ...home.summary,
      kind: home.monthKind,
      pots: home.potNames,
      unplanned: { amount: 0 },
      lineNames: [{ id: COURSES, name: "Courses" }],
    }).contributor;
    expect(home.summary.figures.leftToSpend).toBeLessThan(0);
    expect(named?.target).toBe(COURSES);
    expect(named?.text).toContain(
      `${((dec?.over ?? 0) / 100).toFixed(2).replace(".", ",")}`,
    );
  });

  it("a line's move is for the month it shows, its sources that month's", () => {
    expect(home.moves[COURSES]).toMatchObject({ target: COURSES, month: JAN });
    const sorties = home.moves[COURSES]?.sources.spending.find(
      (x) => x.lineId === X.lines.sorties,
    );
    // janvier's whole plan: nothing is spent on it yet.
    expect(sorties?.room).toBe(6000);
    expect(home.moves.hero?.month).toBe(DEC);
  });
});

describe("Home's lines in a month that isn't the one shown", () => {
  const seventh = d("2027-01-07");
  const home = (s: TestStore, month: MonthKey) => {
    const read = homeBundle(s.state, { today: seventh, month });
    if (read.kind !== "month") throw new Error("setup");
    return read;
  };
  const over = (archived: boolean) => {
    const s = store(10, seventh, [onCourses(40000, d("2027-01-06"))]);
    const card = s.get("account", CARD);
    if (archived && card) {
      s.put("account", { ...card, archivedAt: "2027-01-05T10:00:00.000Z" });
    }
    return s;
  };

  it("décembre closed before its archived account's last day: no move, as the command refuses it", () => {
    const s = over(true);
    s.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    const read = home(s, JAN);
    expect(read.summary.lines.find((l) => l.lineId === COURSES)).toMatchObject({
      month: DEC,
    });
    expect(read.lineKinds[COURSES]).toBe("closed");
    expect(read.moves[COURSES]).toBeUndefined();
    expect(read.lineKinds[X.lines.sorties]).toBe("current");
  });

  it("décembre open: the move is décembre's, from janvier and from décembre", () => {
    const s = over(false);
    for (const month of [JAN, DEC]) {
      const read = home(s, month);
      expect(read.lineKinds[COURSES]).toBe("current");
      expect(read.moves[COURSES]).toMatchObject({ month: DEC });
    }
    expect(home(s, DEC).lineKinds[X.lines.sorties]).toBe("pastOpen");
  });
});

describe("lineHeaderBundle", () => {
  const s = store(2, THIRD, [onCourses()]);
  it("opens on the month the line is in; the month asked for otherwise", () => {
    expect(
      lineHeaderBundle(s.state, { today: THIRD, lineId: COURSES }),
    ).toMatchObject({
      month: JAN,
      current: DEC,
      kind: "current",
      planned: 14000,
      progress: { month: JAN, spent: 2000 },
    });
    expect(
      lineHeaderBundle(s.state, {
        today: THIRD,
        lineId: COURSES,
        month: DEC,
      }),
    ).toMatchObject({
      month: DEC,
      kind: "pastOpen",
      planned: 17500,
      progress: { month: DEC },
    });
    expect(
      lineHeaderBundle(s.state, { today: THIRD, lineId: X.lines.sorties }),
    ).toMatchObject({ month: DEC, kind: "current" });
  });
});

describe("the check-in on 27 December", () => {
  it("next week holds Titres-restaurant of 2 January, once", () => {
    const today = d("2026-12-27");
    const review = checkInReviewOf(store(2, today).state, { today });
    expect(
      review?.dueNextWeek
        .filter((i) => i.lineId === TITRES)
        .map((i) => [i.month, i.dueDate]),
    ).toEqual([[JAN, "2027-01-02"]]);
  });
});

describe("the close waits for every active account", () => {
  const fifth = d("2027-01-05");
  const toClose = (s: TestStore, today: IsoDate) =>
    monthToClose(closesOf(s.state), calendarOf(s), today);
  const archiveCard = (s: TestStore) => {
    const card = s.get("account", CARD);
    if (!card) throw new Error("no card");
    s.put("account", { ...card, archivedAt: "2027-01-01T10:00:00.000Z" });
  };

  it("monthOverAfter: the budget's last day, or a later account's", () => {
    expect(monthOverAfter(DEC, calendarOf(store(null, fifth)))).toBe(
      "2027-01-04",
    );
    expect(monthOverAfter(DEC, calendarOf(store(2, fifth)))).toBe("2027-01-04");
    expect(monthOverAfter(DEC, calendarOf(store(10, fifth)))).toBe(
      "2027-01-09",
    );
    expect(monthOverAfter(NOV, calendarOf(store(10, fifth)))).toBe(
      "2026-12-09",
    );
  });

  it("an account on the 10th: décembre closes from 10 January", () => {
    const s = store(10, fifth);
    const text = "Décembre se termine le 9 janvier.";
    expect(closePreviewOf(s.state, DEC, fifth)).toMatchObject({
      error: "conflict",
      message: text,
    });
    expect(closeBundle(s.state, { today: fifth, month: DEC })).toEqual({
      kind: "notOver",
      month: DEC,
      text,
    });
    expect(
      s.run({
        type: "month.close",
        month: DEC,
        body: { leftoverChoice: null },
      }),
    ).toMatchObject({ error: "conflict", message: text });
    expect(toClose(s, fifth)).toBeNull();
    const home = homeBundle(s.state, { today: fifth });
    expect(home).toMatchObject({ kind: "month", monthToClose: null });
    const overOn = (today: IsoDate, month: MonthKey) => {
      const read = homeBundle(s.state, { today, month });
      return read.kind === "month" && read.monthOver;
    };
    expect(overOn(fifth, DEC)).toBe(false);
    expect(overOn(d("2027-01-09"), DEC)).toBe(false);
    expect(overOn(d("2027-01-10"), DEC)).toBe(true);
    expect(overOn(fifth, NOV)).toBe(true);

    const tenth = d("2027-01-10");
    s.at(tenth);
    expect(closePreviewOf(s.state, DEC, tenth)).toMatchObject({
      month: DEC,
      closeFirst: null,
    });
    expect(closeBundle(s.state, { today: tenth, month: DEC }).kind).toBe(
      "open",
    );
    expect(toClose(s, tenth)).toBe(DEC);
  });

  it("an archived account doesn't delay it", () => {
    const s = store(10, fifth);
    archiveCard(s);
    expect(toClose(s, fifth)).toBe(DEC);
    expect(closeBundle(s.state, { today: fifth, month: DEC }).kind).toBe(
      "open",
    );
  });

  it("an account on the 2nd: décembre closes from 5 January, as the budget's", () => {
    const s = store(2, fifth);
    expect(toClose(s, d("2027-01-04"))).toBeNull();
    expect(toClose(s, fifth)).toBe(DEC);
    expect(closePreviewOf(s.state, DEC, d("2027-01-04"))).toMatchObject({
      message: "Décembre se termine le 4 janvier.",
    });
    expect(closePreviewOf(s.state, DEC, fifth)).toMatchObject({ month: DEC });
  });

  it("a closed month stays closed when the account comes back", () => {
    const s = store(10, fifth);
    const card = s.get("account", CARD);
    archiveCard(s);
    s.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    s.put("account", card);
    expect(closeBundle(s.state, { today: fifth, month: DEC }).kind).toBe(
      "closed",
    );
    expect(
      listMonthsOf(s.state, fifth)?.months.find((m) => m.month === DEC)?.status,
    ).toBe("closed");
  });
});

describe("month.close: a loan paid off by the line's own last day", () => {
  it("décembre's payment of 8 January, on an account of the 10th, ends the loan with décembre", () => {
    const tenth = d("2027-01-10");
    const s = store(10, tenth);
    const loan = X.accounts.pretAuto;
    const line = s.get("line", X.lines.pretAuto);
    if (!line) throw new Error("no line");
    s.put("line", { ...line, defaultAccountId: CARD, dueDay: 8 });
    s.put(
      "transaction",
      ownMonthExpense({
        date: d("2027-01-08"),
        lineId: line.id as Id,
        amount: 99_999_99,
      }),
    );
    const close = s.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(close.close.effects.archivedAccountIds).toEqual([loan]);
  });
});
