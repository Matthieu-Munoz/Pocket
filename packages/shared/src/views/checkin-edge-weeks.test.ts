// The check-in's edge weeks (Phase 6 hands on, Phase 7 Task F1): a Monday
// that starts a new budget month, the week of 28 décembre → 3 janvier, and
// the setup day. The example world's months start on the 5th.
import { describe, expect, it } from "vitest";
import type { LineOverride } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { weekOf } from "../engine/calendar";
import { checkInWeek } from "../engine/checkin";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { checkInBannerOf, checkInReviewOf } from "./checkin";
import { TestStore, txRow } from "./testing";

const A = X.accounts;
const L = X.lines;

let n = 0;
const nextId = () =>
  `0193a5b2-7c00-7000-8000-0000000e${(n++).toString(16).padStart(4, "0")}` as Id;

const review = (s: TestStore, today: IsoDate, week?: IsoDate) => {
  const r = checkInReviewOf(s.state, { today, week });
  if (!r) throw new Error("no rules");
  return r;
};

const expense = (date: string, amount: number, lineId: Id | null = null) =>
  txRow({
    id: nextId(),
    accountId: A.compteCourant,
    amount,
    date: date as IsoDate,
    lineId,
    name: lineId === null ? "Kiosque" : null,
  });

describe("a Monday that starts a new budget month (lundi 5 avril 2027)", () => {
  const monday = "2027-04-05" as IsoDate;
  const last = weekOf("2027-04-04" as IsoDate); // 29 mars → 4 avril, all mars

  it("Monday reviews last week, which is all of mars's end", () => {
    expect(checkInWeek(monday, new Date("2027-04-05T09:00:00Z"), [])).toEqual(
      last,
    );
  });

  it("mars's extra on Courses moved that week counts on the week (the week's month, not today's)", () => {
    const s = new TestStore(W, monday);
    const extra: LineOverride = {
      id: nextId(),
      lineId: L.courses,
      month: "2027-03" as MonthKey,
      amount: 1000,
      createdAt: "2027-04-01T10:00:00.000Z",
      updatedAt: "2027-04-01T10:00:00.000Z",
    };
    s.put("lineOverride", extra);
    s.put("transaction", expense("2027-04-02", 2000, L.courses));
    const r = review(s, monday, last.start);
    expect(r.week).toEqual(last);
    expect(r.straddle).toBeNull();
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 4500, spent: 2000 },
    ]);
  });

  it("spent and hors plan hold the week's rows, the last day of mars included; next week is avril's", () => {
    const s = new TestStore(W, monday);
    const sunday = expense("2027-04-04", 1500);
    s.put("transaction", sunday, expense("2027-03-29", 500));
    const r = review(s, monday, last.start);
    expect(r.spent).toBe(2000);
    expect(r.unplanned.map((t) => t.date)).toEqual([
      "2027-03-29",
      "2027-04-04",
    ]);
    // 5 → 11 avril: Loyer and the 5th's lines, Électricité on the 10th.
    expect(new Set(r.dueNextWeek.map((d) => d.month))).toEqual(
      new Set(["2027-04"]),
    );
    expect(r.dueNextWeek.map((d) => d.lineId)).toContain(L.loyer);
    expect(r.monthReminder.month).toBe("2027-04");
    expect(
      checkInBannerOf(s.state, monday, new Date("2027-04-05T09:00:00.000Z")),
    ).toEqual({ week: last.start, spent: 2000 });
  });
});

describe("the week of 28 décembre → 3 janvier (one budget month, two years)", () => {
  const sunday = "2027-01-03" as IsoDate;
  const week = weekOf(sunday);

  it("is 28 décembre → 3 janvier, all in décembre (5 décembre → 4 janvier)", () => {
    expect(week).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    const s = new TestStore(W, sunday);
    const r = review(s, sunday);
    expect(r.straddle).toBeNull();
    expect(r.monthReminder).toMatchObject({
      month: "2026-12",
      monthEnd: "2027-01-04",
    });
  });

  it("rows on both sides of New Year count; next week (4 → 10 janvier) reaches janvier", () => {
    const s = new TestStore(W, sunday);
    s.put(
      "transaction",
      expense("2026-12-31", 1200, L.courses),
      expense("2027-01-01", 800, L.courses),
      expense("2027-01-02", 300),
    );
    const r = review(s, sunday);
    expect(r.spent).toBe(2300);
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 2000 },
    ]);
    const due = r.dueNextWeek;
    expect(due.every((d) => d.dueDate >= "2027-01-04")).toBe(true);
    expect(due.every((d) => d.dueDate <= "2027-01-10")).toBe(true);
    expect(due.some((d) => d.lineId === L.loyer && d.month === "2027-01")).toBe(
      true,
    );
  });

  it("Monday 4 janvier, décembre's last day, still reviews it", () => {
    const monday = "2027-01-04" as IsoDate;
    expect(checkInWeek(monday, new Date("2027-01-04T09:00:00Z"), [])).toEqual(
      week,
    );
    const s = new TestStore(W, monday);
    s.put("transaction", expense("2027-01-01", 800, L.courses));
    expect(review(s, monday, week.start).spent).toBe(800);
  });
});

describe("the setup day", () => {
  it("setup on a Monday: that day reviews the week it starts, not the week before Pocket", () => {
    const setup = "2026-12-14" as IsoDate; // lundi
    expect(
      checkInWeek(setup, new Date("2026-12-14T19:00:00Z"), [], setup),
    ).toEqual(weekOf(setup));
    // Without a setup day, or once it is past, a Monday reviews last week.
    expect(checkInWeek(setup, new Date("2026-12-14T19:00:00Z"), [])).toEqual(
      weekOf("2026-12-13" as IsoDate),
    );
    const later = "2026-12-21" as IsoDate;
    expect(
      checkInWeek(later, new Date("2026-12-21T19:00:00Z"), [], setup),
    ).toEqual(weekOf("2026-12-20" as IsoDate));
  });

  it("setup on a Sunday: the first week is that one day", () => {
    const setup = "2026-12-13" as IsoDate;
    const s = new TestStore(W, setup);
    for (const a of s.all("account")) {
      s.put("account", { ...a, startingDate: setup });
    }
    s.put("transaction", expense("2026-12-12", 999), expense(setup, 400));
    const r = review(s, setup);
    expect(r.firstWeek).toBe(setup);
    expect(r.unplanned.map((t) => t.date)).toEqual([setup]);
  });
});

describe("a short budget month: the week starts in the month before and reaches the month after", () => {
  // What `changeStartDay(..., 1)` writes in Nov 2027: décembre is 28 → 31.
  const rules = [
    { fromMonth: "2027-07" as MonthKey, startDay: 28 },
    { fromMonth: "2028-01" as MonthKey, startDay: 1 },
  ];
  const today = "2027-12-29" as IsoDate;

  it("reviews 27 décembre → 2 janvier with novembre, décembre and janvier", () => {
    const s = new TestStore({ ...W, rules }, today);
    s.put("transaction", expense("2028-01-01", 700, L.courses));
    const r = review(s, today);
    expect(r.week).toEqual({ start: "2027-12-27", end: "2028-01-02" });
    expect(r.straddle?.map((p) => p.month)).toEqual([
      "2027-11",
      "2027-12",
      "2028-01",
    ]);
    expect(r.monthReminder.month).toBe("2027-12");
    // janvier's weekly lines and its Loyer on the 5th (next week: 3 → 9 janvier).
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 700 },
    ]);
    expect(
      r.dueNextWeek.some(
        (d) =>
          d.lineId === L.loyer &&
          d.month === "2028-01" &&
          d.dueDate === "2028-01-05",
      ),
    ).toBe(true);
  });
});
