// An account on a month of its own, on the phone (owner round 3, design §4):
// Home's lines, the move sheet, the check-in's months and the close read the
// shared formulas, as the web's bundles do.
import {
  checkInReviewOf,
  DEFAULT_REMINDERS,
  type IsoDate,
  lineRowMeta,
  type MonthInput,
  type MonthKey,
  monthSummaryOf,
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
import { monthToCloseFor } from "@/data/close";
import { monthInputFor } from "@/data/month-input";
import type { LocalData } from "@/data/view";
import { linkContext } from "@/notifications/links";
import { plan } from "@/notifications/scheduler";
import { rowContext, rowText } from "@/ui/activity/days";
import { transactionDetail } from "@/ui/activity/detail";
import {
  lineHeaderModel,
  lineHeaderMonth,
  lineTransactions,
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
import {
  heroAction,
  homeContext,
  homeModel,
  moveSheetInput,
  summaryFromInput,
} from "./home-model";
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
  const summary = summaryFromInput(
    monthInputFor(data, DEC, THIRD) as MonthInput,
    THIRD,
  );

  it("Home's lines and due items are the shared summary's", () => {
    const shared = monthSummaryOf(state, DEC, THIRD);
    expect(summary.lines).toEqual(shared?.lines);
    expect(summary.due).toEqual(shared?.due);
    expect(summary.monthLines).toEqual(shared?.monthLines);
    expect(summary.figures).toEqual(shared?.figures);
  });

  it("Courses' row is janvier's, and its move is janvier's _ce mois-ci_", () => {
    const ctx = homeContext(data, THIRD);
    const row = homeModel(summary, ctx).lines.find(
      (l) => l.line.id === COURSES,
    );
    expect(row?.month).toBe(JAN);
    const over = row?.view.move ?? 0;
    expect(over).toBeGreaterThan(0);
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

  it("the rows say janvier, seen and heard; the others nothing (Task U2)", () => {
    const model = homeModel(summary, homeContext(data, THIRD));
    const row = model.lines.find((l) => l.line.id === COURSES);
    expect(row && lineRowMeta(row.view)).toBe("Cette semaine · janvier");
    expect(row?.view.spoken).toMatch(/^Courses, janvier, cette semaine /);
    for (const other of model.lines.filter((l) => l !== row))
      expect(other.view.monthLabel).toBeNull();
    const titres = model.upcoming.find(
      (u) => u.line.id === X.lines.titresRestaurant,
    );
    expect(titres?.item.month).toBe(JAN);
    expect(titres?.view.meta).toBe("Prévu le 2, à valider · janvier");
    expect(titres?.view.validate).toBe(true);
    expect(titres?.spoken).toMatch(/^Titres-restaurant, janvier, /);
  });

  it("the line's page opens on janvier, with its week (Task U2)", () => {
    const line = data.lines.find((l) => l.id === COURSES);
    if (!line) throw new Error("no line");
    expect(lineHeaderMonth(line, THIRD, data)).toBe(JAN);
    expect(lineHeaderMonth(null, THIRD, data)).toBe(DEC);
    const input = monthInputFor(data, JAN, THIRD) as MonthInput;
    const header = lineHeaderModel(input, COURSES, THIRD);
    expect(header?.week?.label).toBe("Cette semaine");
    expect(header?.month.bar).toMatchObject({ spent: 21000, planned: 14000 });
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
      "Compte pour janvier",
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
  const listOf = (month: MonthKey) =>
    lineTransactions(data, COURSES, month, data);
  const total = (rows: Transaction[]) =>
    rows.reduce(
      (sum, t) => sum + (t.type === "refund" ? -t.amount : t.amount),
      0,
    );
  const homeSpent = (month: MonthKey) =>
    lineHeaderModel(
      monthInputFor(data, month, today) as MonthInput,
      COURSES,
      today,
    )?.month.bar.spent;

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
  const modelOf = (data: LocalData, month: MonthKey, today: IsoDate) =>
    homeModel(
      summaryFromInput(monthInputFor(data, month, today) as MonthInput, today),
      homeContext(data, today),
    );

  it("décembre's hero offers its close from 10 January", () => {
    const buttonOn = (today: IsoDate) => {
      const { kind, month, over } = modelOf(phone(10, today).data, DEC, today);
      expect(kind).toBe("pastOpen");
      return heroAction(kind, month, over);
    };
    expect(buttonOn(d("2027-01-05"))).toBeNull();
    expect(buttonOn(d("2027-01-09"))).toBeNull();
    expect(buttonOn(d("2027-01-10"))?.label).toBe("Clôturer décembre");
  });

  it("on 7 January Courses' move is décembre's; none once décembre is closed", () => {
    const today = d("2027-01-07");
    const { data } = phone(10, today);
    const row = (world: LocalData, month = JAN) => {
      const found = modelOf(world, month, today).lines.find(
        (l) => l.line.id === COURSES,
      );
      if (!found) throw new Error("no row");
      return found;
    };
    expect(row(data).month).toBe(DEC);
    expect(row(data).view.move).toBeGreaterThan(0);
    // From décembre too, the line reads its current month.
    expect(row(data, DEC).view.weekLabel).not.toBeNull();
    const [close] = data.closes;
    if (!close) throw new Error("no close");
    const closed = {
      ...data,
      accounts: data.accounts.map((a) =>
        a.id === X.accounts.carteTitresRestaurant
          ? { ...a, archivedAt: "2027-01-05T10:00:00.000Z" }
          : a,
      ),
      closes: [...data.closes, { ...close, month: DEC, reopenedAt: null }],
    };
    expect(row(closed).month).toBe(DEC);
    expect(row(closed).view.move).toBeNull();
  });

  it("the close's notification comes on the 10th, at 9 (Task U2)", () => {
    const day = d("2027-01-04");
    const closeAt = (startDay: number) => {
      const { data } = phone(startDay, day);
      return plan(
        DEFAULT_REMINDERS,
        {
          permission: "granted",
          setupDone: true,
          loggedToday: false,
          rules: data.rules,
          accounts: data.accounts,
          closes: data.closes,
          weekly: () => null,
          scheduled: [],
        },
        new Date("2027-01-04T12:00:00.000Z"),
      )
        .schedule.filter((n) => n.id === "close:2026-12")
        .map((n) => n.at);
    };
    expect(closeAt(10)).toEqual([Date.parse("2027-01-10T08:00:00.000Z")]);
    // An account that ends its month before the budget's doesn't change it.
    expect(closeAt(2)).toEqual([Date.parse("2027-01-05T08:00:00.000Z")]);
  });

  it("décembre waits for 10 January", () => {
    const fifth = d("2027-01-05");
    const { data } = phone(10, fifth);
    expect(closeScreenState(data, DEC, fifth)).toEqual({
      kind: "notOver",
      text: "Décembre se termine le 9 janvier.",
    });
    expect(monthToCloseFor(data, fifth)).toBeNull();
    expect(linkContext(data, fifth).monthToClose).toBeNull();
    const tenth = d("2027-01-10");
    expect(closeScreenState(data, DEC, tenth).kind).toBe("open");
    expect(monthToCloseFor(data, tenth)).toBe(DEC);
    expect(linkContext(data, tenth).monthToClose).toBe(DEC);
  });
});
