// An account on a month of its own, on the phone (owner round 3, design §4):
// Home's lines, the move sheet, the check-in's months and the close read the
// shared formulas, as the web's bundles do.
import {
  checkInReviewOf,
  countedRows,
  homeBundle,
  homeObjects,
  type IsoDate,
  lineProgress,
  type MonthInput,
  type MonthKey,
  slipsView,
  type Transaction,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import {
  ownMonthExpense,
  ownMonthWorld,
} from "@pocket/shared/fixtures/own-month";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { checkInInput, localWeekReview } from "@/data/checkin";
import { monthInputFor } from "@/data/month-input";
import { monthTransactions, rowContext, rowText } from "@/ui/activity/days";
import { transactionDetail } from "@/ui/activity/detail";
import {
  lineHeaderModel,
  lineHeaderMonth,
} from "@/ui/activity/line-header-model";
import { ADD_COPY } from "@/ui/add/copy";
import {
  buildSave,
  type DraftContext,
  effectiveCountsFor,
  keyPress,
  newDraft,
  showCountsForChip,
} from "@/ui/add/draft";
import { progressNow, savedLineLeft } from "@/ui/add/what-rows";
import { closeScreenState } from "@/ui/close/close-model";
import { homeContext, moveSheetInput } from "./home-model";
import { localDataOf } from "./local-data";

const d = (s: string) => s as IsoDate;
const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const THIRD = d("2027-01-03");
const COURSES = X.lines.courses;

function phone(startDay: number, today: IsoDate) {
  const world = ownMonthWorld(startDay);
  const state = stateFromWorld({
    ...world,
    transactions: [
      ...world.transactions,
      ownMonthExpense({ date: THIRD, amount: 21000 }),
    ],
  });
  return { state, data: localDataOf(state, today, `${today}T09:00:00.000Z`) };
}

describe("3 January, the vouchers on the 2nd", () => {
  const { state, data } = phone(2, THIRD);
  const home = homeBundle(state, { today: THIRD, month: DEC });
  if (home.kind !== "month") throw new Error("setup");

  it("Courses' row is janvier's, and its move is janvier's _ce mois-ci_", () => {
    const ctx = homeContext(data, THIRD);
    const row = home.summary.lines.find((l) => l.lineId === COURSES);
    expect(row?.month).toBe(JAN);
    expect(home.moves[COURSES]).toMatchObject({ target: COURSES, month: JAN });
    // With nothing missing (a line opened from Plan), the title says the month.
    const target = { lineId: COURSES, amount: 0 };
    const titleIn = (month: MonthKey) =>
      moveSheetInput(
        monthInputFor(data, month, THIRD) as MonthInput,
        ctx,
        target,
      ).view.title;
    expect(titleIn(JAN)).not.toContain("janvier");
    expect(titleIn(DEC)).toContain("décembre");
  });

  it("the line's page opens on janvier, with its week (Task U2)", () => {
    const line = data.lines.find((l) => l.id === COURSES);
    if (!line) throw new Error("no line");
    expect(lineHeaderMonth(line, THIRD, data)).toBe(JAN);
    expect(lineHeaderMonth(null, THIRD, data)).toBe(DEC);
    const input = monthInputFor(data, JAN, THIRD) as MonthInput;
    const header = lineHeaderModel(input, COURSES, THIRD);
    expect(header?.week?.label).toBe("Cette semaine");
    expect(
      lineProgress(input, THIRD).find((p) => p.lineId === COURSES),
    ).toMatchObject({ spent: 21000, planned: 14000 });
    // Décembre is over for the line: no week.
    const before = monthInputFor(data, DEC, THIRD) as MonthInput;
    expect(lineHeaderModel(before, COURSES, THIRD)?.week).toBeNull();
  });

  it("Activity explains the row: Compte pour janvier (Task U2)", () => {
    const tx = data.transactions.find(
      (t) => t.lineId === COURSES && t.date === THIRD,
    ) as Transaction;
    const ctx = rowContext(data, THIRD);
    expect(
      rowText(tx, ctx)
        .lines.flat()
        .map((p) => p.text.toLowerCase()),
    ).toContain("compte pour janvier");
    expect(rowText(tx, ctx).spoken).toContain("ompte pour janvier");
    const detail = transactionDetail(tx, ctx);
    expect(detail.rows.find((r) => r.key === "countsFor")?.value).toBe(
      "Janvier",
    );
  });

  it("Add: the chip says janvier, and the figures are janvier's (Task U2)", () => {
    const ctx: DraftContext = { ...data, defaultAccountId: null };
    const picked = newDraft({ today: THIRD, ctx, lineId: COURSES });
    const draft = keyPress(keyPress(picked, "1").draft, "2").draft;
    expect(showCountsForChip(draft, ctx)).toBe(true);
    expect(ADD_COPY.countsFor(effectiveCountsFor(draft, ctx))).toBe(
      "Compte pour janvier 2027",
    );
    // Before the save: _reste_ of the line's own month and week.
    const now = progressNow(data, THIRD).get(COURSES);
    expect(now).toMatchObject({ month: JAN, spent: 21000 });
    const save = buildSave(draft, ctx, undefined);
    if (!save.ok) throw new Error("refused");
    expect(save.body.countsFor).toBe(JAN);
    const saved = {
      ...(data.transactions.find((t) => t.lineId === COURSES) as Transaction),
      ...save.body,
      id: X.transactions.loyer,
    } as Transaction;
    // This week (28 December → 3 January): 35 € less 210 €, then 12 € more.
    expect(savedLineLeft(data, saved, THIRD)).toBe(3500 - 21000 - 1200);
    // Counted for décembre by hand: not the figure on screen.
    const other = { ...saved, countsFor: DEC };
    expect(savedLineLeft(data, other, THIRD)).toBeNull();
  });

  it("the check-in of 21 → 27 December reads janvier, as the web's", () => {
    const today = d("2026-12-27");
    const then = phone(2, today);
    expect(checkInInput(then.data, today)?.others.map((m) => m.month)).toEqual([
      JAN,
    ]);
    expect(localWeekReview(then.data, today)?.dueNextWeek).toEqual(
      checkInReviewOf(then.state, { today })?.dueNextWeek,
    );
  });
});

// Owner round 4, Task T1: a line's list holds what its total counts. Home,
// the check-in and the close open `/line/[id]` with the month of the figure.
describe.each([
  ["the line's account on the 2nd", 2, null],
  ["the budget on the 1st", null, 1],
])("a line's list and its figure, %s", (_name, own, budget) => {
  const today = d("2027-01-10");
  const forDec = ownMonthExpense({
    date: THIRD,
    amount: 1200,
    countsFor: DEC,
  });
  const refund = {
    ...ownMonthExpense({
      date: d("2027-01-06"),
      amount: 300,
      countsFor: DEC,
    }),
    type: "refund" as const,
  };
  const ofJan = ownMonthExpense({ date: d("2027-01-07"), amount: 700 });
  const world = ownMonthWorld(own);
  const state = stateFromWorld({
    ...world,
    rules: world.rules.map((r) =>
      budget === null ? r : { ...r, startDay: budget },
    ),
    transactions: [...world.transactions, forDec, refund, ofJan],
  });
  const data = localDataOf(state, today, `${today}T09:00:00.000Z`);
  // What a line's page counts: the month's counted rows on the line.
  const listOf = (month: MonthKey) =>
    monthTransactions(countedRows(data.transactions, data), month, data).filter(
      (t) => t.lineId === COURSES,
    );
  const total = (rows: Transaction[]) =>
    rows.reduce(
      (sum, t) => sum + (t.type === "refund" ? -t.amount : t.amount),
      0,
    );
  const homeSpent = (month: MonthKey) =>
    lineProgress(monthInputFor(data, month, today) as MonthInput, today).find(
      (p) => p.lineId === COURSES,
    )?.spent;

  it("the 12 € of 3 January _Compte pour décembre_ is in décembre's, not janvier's", () => {
    const dec = listOf(DEC).map((t) => t.id);
    expect(dec).toEqual(expect.arrayContaining([forDec.id, refund.id]));
    expect(dec).not.toContain(ofJan.id);
    expect(listOf(JAN).map((t) => t.id)).toEqual([ofJan.id]);
  });

  it("the rows add up to the line's figure, on Home and in the close", () => {
    expect(total(listOf(DEC))).toBe(homeSpent(DEC));
    expect(total(listOf(JAN))).toBe(homeSpent(JAN));
    const close = closeScreenState(data, DEC, today);
    if (close.kind !== "open") throw new Error(close.kind);
    expect(total(listOf(DEC))).toBe(
      close.preview.lines.find((l) => l.lineId === COURSES)?.actual,
    );
  });

  // Said when the month isn't the budget's for that date (activity.md § Data).
  it.runIf(budget === 1)("the row keeps Compte pour décembre", () => {
    expect(
      rowText(forDec as Transaction, rowContext(data, today)).spoken,
    ).toContain("ompte pour décembre");
  });
});

describe("an account on the 10th", () => {
  const homeOn = (today: IsoDate, month: MonthKey) => {
    const { state } = phone(10, today);
    const home = homeBundle(state, { today, month });
    if (home.kind !== "month") throw new Error("setup");
    return { home, objects: homeObjects(state, home, 0) };
  };

  it("décembre's slip offers its close from 10 January", () => {
    const waiting = (today: IsoDate) =>
      slipsView({
        ...homeOn(today, DEC).objects.slips,
        sync: null,
        tipsSeen: [],
        mouse: false,
        later: [],
      }).all.map((slip) => slip.id);
    expect(homeOn(d("2027-01-05"), DEC).home.monthKind).toBe("pastOpen");
    expect(waiting(d("2027-01-05"))).toEqual([]);
    expect(waiting(d("2027-01-09"))).toEqual([]);
    expect(waiting(d("2027-01-10"))).toEqual(["close:2026-12"]);
  });

  it("on 7 January Courses' bar is décembre's, and can be covered", () => {
    const { home, objects } = homeOn(d("2027-01-07"), JAN);
    expect(home.summary.lines.find((l) => l.lineId === COURSES)?.month).toBe(
      DEC,
    );
    const bar = objects.lines.bars.find((b) => b.id === COURSES);
    expect(bar?.over).toBe(true);
    expect(bar?.panel.actions.map((a) => a.kind)).toContain("cover");
  });
});
