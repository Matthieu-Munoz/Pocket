// Ported from the service's checkin.test.ts and checkin.figures.test.ts: the
// review of a week over the local state, the banner, and _Terminer_
// (`checkIn.done`) as one deterministic record.
import { beforeEach, describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import {
  checkInBannerOf,
  checkInBundle,
  checkInReviewOf,
  clockOn,
} from "./checkin";
import { homeBundle } from "./home";
import { pointBundle, weekLineMonth } from "./point";
import { logAutomaticForTest, TestStore, txRow } from "./testing";

const A = X.accounts;
const L = X.lines;
const T = X.transactions;
const DEC = "2026-12" as MonthKey;
const sunday = "2026-12-13" as IsoDate;
const monday = "2026-12-07" as IsoDate;

let n = 0;
const nextId = () =>
  `0193a5b2-7c00-7000-8000-0000000c${(n++).toString(16).padStart(4, "0")}` as Id;

/** The design's example week (checkin.figures.test.ts): the seed plus what the example adds. */
function exampleWeek(today: IsoDate = sunday): {
  s: TestStore;
  boulangerie: Id;
} {
  const s = new TestStore(W, today);
  logAutomaticForTest(s, today);
  // Électricité validated at 71,20 € on the 10th.
  s.put(
    "transaction",
    txRow({
      id: nextId(),
      accountId: A.compteCourant,
      amount: 7120,
      date: "2026-12-10" as IsoDate,
      lineId: L.electricite,
      occurrenceMonth: DEC,
    }),
  );
  // Courses 12,50 € on Friday 11 with the meal-voucher card.
  s.put(
    "transaction",
    txRow({
      id: nextId(),
      accountId: A.carteTitresRestaurant,
      amount: 1250,
      date: "2026-12-11" as IsoDate,
      lineId: L.courses,
    }),
  );
  const boulangerie = nextId();
  s.put(
    "transaction",
    txRow({
      id: boulangerie,
      accountId: A.especes,
      amount: 420,
      date: "2026-12-12" as IsoDate,
      name: "Boulangerie",
    }),
  );
  return { s, boulangerie };
}

const review = (s: TestStore, week: IsoDate, today: IsoDate) => {
  const r = checkInReviewOf(s.state, { today, week });
  if (!r) throw new Error("no rules");
  return r;
};

describe("the example week (checkin.figures)", () => {
  it("189,00 €, Courses 34,50 € sur 35 €, two hors plan, next week, the balance, the month", () => {
    const { s, boulangerie } = exampleWeek();
    const r = review(s, sunday, sunday);
    expect(r.week).toEqual({ start: monday, end: sunday });
    expect(r.spent).toBe(18900);
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 3450 },
    ]);
    expect(r.unplanned.map((tx) => [tx.id, tx.amount, tx.date])).toEqual([
      [T.pharmacie, 740, "2026-12-09"],
      [boulangerie, 420, "2026-12-12"],
    ]);
    expect(
      r.dueNextWeek.map((d) => [d.lineId, d.planned, d.dueDate, d.automatic]),
    ).toEqual([
      [L.netflix, 1349, "2026-12-15", true],
      [L.pretEtudiant, 9500, "2026-12-15", true],
    ]);
    expect(r.balanceCheck).toEqual({
      accountId: A.compteCourant,
      balance: 139516,
    });
    expect(r.monthReminder).toEqual({
      month: "2026-12",
      leftToSpend: 76575,
      forecast: 50045,
      perDay: 2175,
      monthEnd: "2027-01-04",
    });
    expect(r.straddle).toBeNull();
    expect(r.firstWeek).toBeNull();
    expect(r.doneAt).toBeNull();
  });

  it("Home's banner on Sunday 19:05 carries the week's 189,00 €; gone once done", () => {
    const { s } = exampleWeek();
    const now = "2026-12-13T18:05:00.000Z";
    const home = homeBundle(s.state, { today: sunday, now });
    expect(home.kind === "month" && home.summary.checkIn).toEqual({
      week: monday,
      spent: 18900,
    });
    s.at(sunday, now);
    s.ok({ type: "checkIn.done", body: { week: sunday } });
    const after = homeBundle(s.state, { today: sunday, now });
    expect(after.kind === "month" && after.summary.checkIn).toBeNull();
  });

  it("Monday 11 January reviews 4 → 10 January: a hors plan expense on the 4th is in spent and unplanned", () => {
    const { s } = exampleWeek();
    const mon = "2027-01-11" as IsoDate;
    const week = "2027-01-04" as IsoDate;
    const before = review(s, week, mon);
    const cadeau = nextId();
    s.put(
      "transaction",
      txRow({
        id: cadeau,
        accountId: A.compteCourant,
        amount: 2500,
        date: week,
        name: "Cadeau",
      }),
    );
    const r = review(s, week, mon);
    expect(r.week).toEqual({ start: week, end: "2027-01-10" });
    expect(r.spent).toBe(before.spent + 2500);
    expect(r.unplanned.map((tx) => tx.id)).toContain(cadeau);
    expect(
      checkInBannerOf(s.state, mon, new Date("2027-01-11T09:00:00.000Z")),
    ).toEqual({
      week,
      spent: r.spent,
    });
  });

  it("the balance check is settings' default account, with its real balance", () => {
    const { s } = exampleWeek();
    const courant = W.accounts[0];
    if (!courant) throw new Error("no account");
    const joint = nextId();
    s.put("account", {
      ...courant,
      id: joint,
      name: "Compte joint",
      startingBalance: 50000,
      startingDate: "2025-01-01" as IsoDate,
      sortOrder: 6,
    });
    s.put(
      "transaction",
      txRow({
        id: nextId(),
        accountId: joint,
        amount: 1000,
        date: "2025-03-01" as IsoDate,
        name: "Ancien",
      }),
    );
    s.ok({ type: "settings.patch", body: { defaultAccountId: joint } });
    expect(review(s, sunday, sunday).balanceCheck).toEqual({
      accountId: joint,
      balance: 49000,
    });
  });
});

describe("the review (checkin.test)", () => {
  it("any day of the week reviews that week; no day: the week of today", () => {
    const s = new TestStore(W, sunday);
    expect(review(s, "2026-12-09" as IsoDate, sunday).week).toEqual({
      start: monday,
      end: sunday,
    });
    expect(
      checkInReviewOf(s.state, { today: "2026-12-10" as IsoDate })?.week,
    ).toEqual({
      start: monday,
      end: sunday,
    });
  });

  it("a week done answers its doneAt", () => {
    const s = new TestStore(W, sunday);
    s.at(sunday, "2026-12-13T18:05:00.000Z");
    s.ok({ type: "checkIn.done", body: { week: sunday } });
    expect(review(s, sunday, sunday).doneAt).toBe("2026-12-13T18:05:00.000Z");
  });

  it("before setup's start day: nothing to review", () => {
    const s = new TestStore(null, sunday);
    expect(checkInReviewOf(s.state, { today: sunday })).toBeNull();
    expect(checkInBundle(s.state, { today: sunday })).toBeNull();
  });
});

describe("Laisser hors plan, remembered (D14)", () => {
  it("a kept purchase leaves the review and Home's count; undo brings it back", () => {
    const { s, boulangerie } = exampleWeek();
    const kept = s.ok({
      type: "checkIn.keepUnplanned",
      body: { transactionId: T.pharmacie },
    });
    expect(kept).toMatchObject({
      id: idFor("unplannedKept", [T.pharmacie]),
      transactionId: T.pharmacie,
    });
    expect(review(s, sunday, sunday).unplanned.map((tx) => tx.id)).toEqual([
      boulangerie,
    ]);
    // Still counted in what the week spent.
    expect(review(s, sunday, sunday).spent).toBe(18900);
    s.ok({
      type: "checkIn.unkeepUnplanned",
      body: { transactionId: T.pharmacie },
    });
    expect(review(s, sunday, sunday).unplanned.map((tx) => tx.id)).toEqual([
      T.pharmacie,
      boulangerie,
    ]);
  });

  it("kept twice, or on two devices: one record, the same id", () => {
    const a = exampleWeek().s;
    const b = exampleWeek().s;
    const body = { transactionId: T.pharmacie };
    const wa = a.run({ type: "checkIn.keepUnplanned", body });
    const wb = b.run({ type: "checkIn.keepUnplanned", body });
    expect("writes" in wa && wa.writes.map((w) => w.id)).toEqual(
      "writes" in wb && wb.writes.map((w) => w.id),
    );
    expect(a.run({ type: "checkIn.keepUnplanned", body })).toMatchObject({
      writes: [],
    });
    expect(a.all("unplannedKept")).toHaveLength(1);
  });

  it("refuses a purchase that doesn't exist (404) or already has a line (400); undo of nothing writes nothing", () => {
    const { s } = exampleWeek();
    expect(
      s.run({
        type: "checkIn.keepUnplanned",
        body: { transactionId: nextId() },
      }),
    ).toMatchObject({ error: "not_found" });
    expect(
      s.run({
        type: "checkIn.keepUnplanned",
        body: { transactionId: T.sortiesResto },
      }),
    ).toMatchObject({ error: "invalid" });
    expect(
      s.run({
        type: "checkIn.unkeepUnplanned",
        body: { transactionId: T.pharmacie },
      }),
    ).toMatchObject({ writes: [] });
  });
});

describe("Point de la semaine's model (D14)", () => {
  it("one slip per purchase outside the plan, then the balance; the days add up to the week", () => {
    const { s, boulangerie } = exampleWeek();
    const p = pointBundle(s.state, { today: sunday });
    if (!p) throw new Error("no point");
    expect(p.done).toBe(false);
    expect(
      p.slips.map((x) => (x.kind === "purchase" ? x.transaction.id : x.kind)),
    ).toEqual([T.pharmacie, boulangerie, "balance"]);
    expect(p.slips[2]).toEqual({
      kind: "balance",
      accountId: A.compteCourant,
      balance: 139516,
    });
    expect(p.days).toHaveLength(7);
    expect(p.days.reduce((a, d) => a + d.spent, 0)).toBe(18900);
    expect(p.days.find((d) => d.date === "2026-12-09")?.unfiled).toBe(740);
    expect(p.days.find((d) => d.date === "2026-12-12")?.unfiled).toBe(420);
    expect(p).toMatchObject({ forecast: 50045, perDay: 2175 });
    // The month a line made for it must start in.
    expect(p.slips[0]).toMatchObject({ kind: "purchase", month: DEC });
  });

  it("a purchase's chips: the everyday lines, what each has left, what choosing it adds", () => {
    const { s } = exampleWeek();
    const p = pointBundle(s.state, { today: sunday });
    const slip = p?.slips[0];
    if (slip?.kind !== "purchase") throw new Error("no purchase slip");
    const courses = slip.chips.find((c) => c.lineId === L.courses);
    expect(courses?.left).toBeGreaterThan(740);
    expect(courses?.delta).toBe(740);
    for (const c of slip.chips) {
      expect(c.delta).toBe(Math.min(740, Math.max(0, c.left)));
    }
    // Filed, Reste à dépenser goes up by that delta.
    const pharmacie = s.get("transaction", T.pharmacie);
    if (!pharmacie) throw new Error("no Pharmacie");
    s.put("transaction", { ...pharmacie, lineId: L.courses });
    expect(pointBundle(s.state, { today: sunday })?.forecast).toBe(50045 + 740);
  });

  it("a line's operations open on the month the week is in, not today's", () => {
    const line = W.lines.find((l) => l.id === L.courses);
    if (!line) throw new Error("no Courses");
    const at = (start: string, end: string, today: string) =>
      weekLineMonth(
        line,
        { start: start as IsoDate, end: end as IsoDate },
        today as IsoDate,
        W,
      );
    expect(at("2026-12-07", "2026-12-13", "2026-12-13")).toBe("2026-12");
    // January starts on the 5th: a Monday that still reviews last week.
    expect(at("2026-12-28", "2027-01-03", "2027-01-05")).toBe("2026-12");
    // Reviewed before the week's end, in the month under way.
    expect(at("2027-01-04", "2027-01-10", "2027-01-04")).toBe("2026-12");
  });

  it("kept out of the plan: no slip; done: no slips at all", () => {
    const { s, boulangerie } = exampleWeek();
    s.ok({
      type: "checkIn.keepUnplanned",
      body: { transactionId: T.pharmacie },
    });
    expect(
      pointBundle(s.state, { today: sunday })?.slips.map((x) =>
        x.kind === "purchase" ? x.transaction.id : x.kind,
      ),
    ).toEqual([boulangerie, "balance"]);
    s.ok({ type: "checkIn.done", body: { week: sunday } });
    expect(pointBundle(s.state, { today: sunday })).toMatchObject({
      done: true,
      slips: [],
    });
  });
});

describe("checkIn.done", () => {
  it("stored as the week's Monday under its natural key; a second _Terminer_ keeps the first doneAt", () => {
    const s = new TestStore(W, sunday);
    s.at("2026-12-10" as IsoDate, "2026-12-13T18:05:00.000Z");
    const a = s.ok({ type: "checkIn.done", body: { week: "2026-12-10" } });
    expect(a).toMatchObject({
      id: idFor("checkIn", [monday]),
      week: monday,
      doneAt: "2026-12-13T18:05:00.000Z",
    });
    s.at("2026-12-14" as IsoDate, "2026-12-14T08:00:00.000Z");
    expect(s.run({ type: "checkIn.done", body: { week: sunday } })).toEqual({
      writes: [],
      result: a,
      notes: [],
    });
    expect(s.all("checkIn").filter((c) => c.week === monday)).toHaveLength(1);
  });

  it("two devices' _Terminer_ for the same week write the same record id", () => {
    const a = new TestStore(W, sunday);
    const b = new TestStore(W, sunday);
    const wa = a.run({ type: "checkIn.done", body: { week: sunday } });
    const wb = b.run({ type: "checkIn.done", body: { week: "2026-12-08" } });
    expect("writes" in wa && wa.writes[0]?.id).toBe(
      "writes" in wb && wb.writes[0]?.id,
    );
  });

  it("a week that isn't a date: 400 invalid", () => {
    const s = new TestStore(W, sunday);
    expect(
      s.run({ type: "checkIn.done", body: { week: "nope" } } as never),
    ).toMatchObject({
      error: "invalid",
    });
  });
});

describe("Home's banner (checkin.test)", () => {
  let s: TestStore;
  let spent: number;
  beforeEach(() => {
    s = new TestStore(W, sunday);
    // The reminder at 19:05, so 19:04 is before it.
    s.ok({
      type: "settings.patch",
      body: { reminders: { weeklyTime: "19:05" } },
    });
    spent = review(s, sunday, sunday).spent;
  });
  const at = (today: string, iso: string) =>
    checkInBannerOf(s.state, today as IsoDate, new Date(iso));

  it("Sunday 19:04: none; 19:05: the week ending today, with what it spent", () => {
    expect(at(sunday, "2026-12-13T18:04:00.000Z")).toBeNull();
    expect(at(sunday, "2026-12-13T18:05:00.000Z")).toEqual({
      week: monday,
      spent,
    });
  });

  it("Monday 23:59: still last week's; Tuesday 00:00: gone", () => {
    expect(at("2026-12-14", "2026-12-14T22:59:00.000Z")).toEqual({
      week: monday,
      spent,
    });
    expect(at("2026-12-15", "2026-12-14T23:00:00.000Z")).toBeNull();
  });

  it("done: gone", () => {
    s.ok({ type: "checkIn.done", body: { week: sunday } });
    expect(at(sunday, "2026-12-13T19:00:00.000Z")).toBeNull();
    expect(at("2026-12-14", "2026-12-14T10:00:00.000Z")).toBeNull();
  });

  it("shown whether or not the weekly reminder is on", () => {
    s.ok({
      type: "settings.patch",
      body: { reminders: { weeklyEnabled: false } },
    });
    expect(at(sunday, "2026-12-13T19:00:00.000Z")).toEqual({
      week: monday,
      spent,
    });
  });

  it("a week that ended before setup's day: none (F1-2, `setupDay`)", () => {
    const settings = s.all("settings")[0];
    if (!settings) throw new Error("no settings");
    // Setup done on Monday 14: last week (7–13) is before Pocket.
    s.put("settings", {
      ...settings,
      setupDoneAt: "2026-12-14T08:00:00.000Z",
    });
    expect(at("2026-12-14", "2026-12-14T10:00:00.000Z")).toBeNull();
    // Done on Sunday 13 instead: the week counts.
    s.put("settings", {
      ...settings,
      setupDoneAt: "2026-12-13T08:00:00.000Z",
    });
    expect(at("2026-12-14", "2026-12-14T10:00:00.000Z")).not.toBeNull();
  });

  it("before setup is done: none", () => {
    const settings = s.all("settings")[0];
    if (!settings) throw new Error("no settings");
    s.put("settings", { ...settings, setupDoneAt: null });
    expect(at(sunday, "2026-12-13T19:00:00.000Z")).toBeNull();
  });
});

describe("clockOn (the banner's clock under a pinned today)", () => {
  it("now itself when today is now's day in Paris", () => {
    const now = new Date("2026-12-13T18:05:00.000Z");
    expect(clockOn(sunday, now)).toBe(now);
  });

  it("the pinned day at now's Paris time of day, winter and summer", () => {
    expect(
      clockOn(sunday, new Date("2026-07-05T17:00:30.000Z")).toISOString(),
    ).toBe("2026-12-13T18:00:30.000Z");
    expect(
      clockOn(
        "2026-07-05" as IsoDate,
        new Date("2026-12-13T18:05:00.000Z"),
      ).toISOString(),
    ).toBe("2026-07-05T17:05:00.000Z");
    // Paris midnight on the 15th: the pinned day's midnight.
    expect(
      clockOn(sunday, new Date("2026-12-14T23:00:00.000Z")).toISOString(),
    ).toBe("2026-12-12T23:00:00.000Z");
  });
});
