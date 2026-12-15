// The check-in page's pure parts (weekly-check-in.md; Phase 6, Task WC1):
// the chips' two lines, a hors plan row, a weekly line over its week, the
// upsert a chip writes, the month that ended in the week, the banner's
// target.
import {
  type Cents,
  checkInReviewOf,
  type Id,
  type IsoDate,
  type MonthKey,
  NBSP,
  type Transaction,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
// The store's test kit isn't exported from @pocket/shared.
import { logAutomaticForTest, TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import type { ActivityWorld } from "@/ui/activity/rows";
import {
  assignUpsert,
  checkInBannerTarget,
  checkInDataOf,
  chipLines,
  monthEndedInWeek,
  unplannedRows,
  unplannedRowView,
  weeklyLineView,
} from "./checkin-view";

const today = "2026-12-13" as IsoDate;
const plain = (s: string) => s.replace(/[  ]/g, " ");

const world: ActivityWorld = {
  today,
  rules: W.rules,
  lines: W.lines,
  groups: W.groups,
  accounts: W.accounts,
  pots: W.pots,
  defaultAccountId: X.accounts.compteCourant as Id,
};

const pharmacie = W.transactions.find(
  (t) => t.id === X.transactions.pharmacie,
) as Transaction;
const boulangerie: Transaction = {
  ...pharmacie,
  id: "01939a00-0000-7000-8000-00000000b001" as Id,
  amount: 420 as Cents,
  date: "2026-12-12" as IsoDate,
  accountId: X.accounts.especes as Id,
  description: null,
  name: "Boulangerie",
  emoji: "🥖",
};

describe("chipLines", () => {
  it("offers the two most used spending lines, never a bill or the description's guess", () => {
    const chips = chipLines(
      {
        rules: W.rules,
        groups: W.groups,
        lines: W.lines,
        overrides: W.overrides,
        transactions: W.transactions,
        carried: [],
        pendingTransfers: W.pendingTransfers,
        pots: W.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
        accounts: W.accounts,
        closes: [],
      },
      today,
    );
    expect(chips).toHaveLength(2);
    expect(chips.map((c) => c.name)).toEqual(["Sorties", "Courses"]);
    for (const chip of chips) {
      expect(W.lines.find((l) => l.id === chip.id)?.kind).toBe("spending");
    }
  });
});

describe("unplannedRowView", () => {
  it("Pharmacie on the default account: its description, the day, no account", () => {
    const row = unplannedRowView(pharmacie, world, ["Courses", "Sorties"]);
    expect(row.title).toBe("Pharmacie");
    expect(row.meta).toBe("Mercredi 9 décembre");
    expect(row.amount).toBe(740);
    expect(row.avatar).toEqual({ kind: "unplanned" });
    expect(plain(row.spoken)).toBe(
      "Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Sorties, Autre.",
    );
  });

  it("a named expense paid in Espèces: its name and emoji, then the account", () => {
    const row = unplannedRowView(boulangerie, world, ["Courses", "Sorties"]);
    expect(row.title).toBe("Boulangerie");
    expect(row.meta).toBe("Samedi 12 décembre, Espèces");
    expect(row.avatar).toEqual({ kind: "unplanned", emoji: "🥖" });
  });
});

describe("assignUpsert", () => {
  it("gives the line and keeps everything else, the name and emoji included", () => {
    const body = assignUpsert(boulangerie, X.lines.courses as Id);
    expect(body).toMatchObject({
      type: "expense",
      amount: 420,
      date: "2026-12-12",
      accountId: X.accounts.especes,
      lineId: X.lines.courses,
      name: "Boulangerie",
      emoji: "🥖",
      description: null,
      tags: boulangerie.tags,
    });
    expect(assignUpsert(boulangerie, null).lineId).toBeNull();
  });
});

describe("weeklyLineView", () => {
  const week = { start: "2026-12-07" as IsoDate, end: "2026-12-13" as IsoDate };
  const courses = { name: "Courses" };

  it("Courses 34,50 € sur 35 €: the week only, no month line", () => {
    const view = weeklyLineView(
      {
        lineId: X.lines.courses as Id,
        planned: 3500 as Cents,
        spent: 3450 as Cents,
      },
      courses,
      week,
      "2026-12" as MonthKey,
    );
    expect(plain(view.trailing.text)).toBe("34,50 €");
    expect(plain(view.plan ?? "")).toBe("sur 35 €");
    expect(view.monthLine).toBeNull();
    expect(view.weekLabel).toBeNull();
    expect(view.sentence).toBeNull();
    expect(view.overTag).toBeNull();
    expect(view.move).toBeNull();
    expect(view.bar).toEqual({ spent: 3450, planned: 3500, carried: 0 });
    expect(view.spoken.startsWith("Courses, cette semaine")).toBe(true);
    expect(view.spoken).not.toContain("mois");
  });

  it("over its week: 8 € de plus cette semaine and the +8 € tag", () => {
    const view = weeklyLineView(
      {
        lineId: X.lines.courses as Id,
        planned: 3500 as Cents,
        spent: 4300 as Cents,
      },
      courses,
      week,
      "2026-12" as MonthKey,
    );
    expect(view.sentence).toEqual({
      text: `8${NBSP}€ de plus cette semaine`,
      tone: "over",
    });
    expect(plain(view.overTag ?? "")).toBe("+8 €");
    expect(view.move).toBeNull();
  });

  it("nothing spent: Rien dépensé", () => {
    const view = weeklyLineView(
      { lineId: X.lines.courses as Id, planned: 3500 as Cents, spent: 0 },
      courses,
      week,
      "2026-12" as MonthKey,
    );
    expect(view.trailing).toEqual({ text: "Rien dépensé", kind: "words" });
  });
});

describe("monthEndedInWeek", () => {
  const rules = W.rules;
  const ended = {
    start: "2026-11-30" as IsoDate,
    end: "2026-12-06" as IsoDate,
  };
  const open = (month: string) => ({
    month: month as MonthKey,
    status: "open" as const,
  });
  const closed = (month: string) => ({
    month: month as MonthKey,
    status: "closed" as const,
  });
  it("novembre ended on Friday 4 December: shown in the week of 30 November", () => {
    expect(
      monthEndedInWeek(
        [open("2026-11"), open("2026-12")],
        { rules, accounts: [] },
        ended,
        "2026-12-06" as IsoDate,
      ),
    ).toBe("2026-11");
  });

  it("an account on the 10th: novembre ends with it, on 9 December", () => {
    const calendar = {
      rules,
      accounts: ownMonthWorld(10, "2026-11" as MonthKey).accounts,
    };
    const ask = (week: { start: IsoDate; end: IsoDate }, day: string) =>
      monthEndedInWeek(
        [open("2026-11"), open("2026-12")],
        calendar,
        week,
        day as IsoDate,
      );
    expect(ask(ended, "2026-12-06")).toBeNull();
    const next = {
      start: "2026-12-07" as IsoDate,
      end: "2026-12-13" as IsoDate,
    };
    expect(ask(next, "2026-12-09")).toBeNull();
    expect(ask(next, "2026-12-10")).toBe("2026-11");
  });

  it("octobre still open too: the week still names novembre", () => {
    expect(
      monthEndedInWeek(
        [open("2026-10"), open("2026-11"), open("2026-12")],
        { rules, accounts: [] },
        ended,
        "2026-12-06" as IsoDate,
      ),
    ).toBe("2026-11");
  });

  it("not in a later week, not while the month runs, not once closed", () => {
    const months = [open("2026-11"), open("2026-12")];
    expect(
      monthEndedInWeek(
        months,
        { rules, accounts: [] },
        { start: "2026-12-07" as IsoDate, end: "2026-12-13" as IsoDate },
        today,
      ),
    ).toBeNull();
    expect(
      monthEndedInWeek(
        months,
        { rules, accounts: [] },
        ended,
        "2026-12-04" as IsoDate,
      ),
    ).toBeNull();
    expect(
      monthEndedInWeek(
        [closed("2026-11"), open("2026-12")],
        { rules, accounts: [] },
        ended,
        "2026-12-06" as IsoDate,
      ),
    ).toBeNull();
  });
});

describe("checkInBannerTarget", () => {
  it("opens the check-in; ✕ hides that week's banner for the session", () => {
    expect(checkInBannerTarget("2026-12-07" as IsoDate)).toEqual({
      href: "/check-in",
      key: "checkIn:2026-12-07",
      storage: "checkIn",
    });
  });
});

describe("checkInDataOf (the check-in on the browser's store)", () => {
  // As the store leaves it: the automatic entries logged up to today.
  const store = new TestStore(W, today);
  logAutomaticForTest(store, today);
  const state = store.state;
  const now = new Date("2026-12-13T18:00:00.000Z");

  it("reviews this week on Sunday, the balance step on Compte courant", () => {
    const data = checkInDataOf(state, { today, now });
    if (data.kind !== "review") throw new Error("no review");
    expect(data.review.week).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(data.review).toEqual(
      checkInReviewOf(state, { today, week: "2026-12-07" as IsoDate }),
    );
    expect(data.review.balanceCheck?.accountId).toBe(X.accounts.compteCourant);
    expect(data.defaultAccountId).toBe(X.accounts.compteCourant);
    expect(data.current).toBe("2026-12");
    expect(data.chips).toHaveLength(2);
    expect(data.monthEnded).toBeNull();
  });

  it("reviews the week ?week= names (any of its days)", () => {
    const data = checkInDataOf(state, { today, now, week: "2026-12-02" });
    expect(data.kind === "review" && data.review.week.start).toBe("2026-11-30");
  });

  it("setup's own Monday reviews the week it starts, not the week before Pocket (F1-2)", () => {
    const monday = "2026-12-14" as IsoDate;
    const setUp = new TestStore(
      {
        ...W,
        settings: { ...W.settings, setupDoneAt: "2026-12-14T08:00:00.000Z" },
      },
      monday,
    );
    const data = checkInDataOf(setUp.state, {
      today: monday,
      now: new Date("2026-12-14T18:00:00.000Z"),
    });
    expect(data.kind === "review" && data.review.week).toEqual({
      start: "2026-12-14",
      end: "2026-12-20",
    });
  });

  it("before setup's start day: Home", () => {
    expect(
      checkInDataOf(stateFromWorld({ ...W, rules: [] }), { today, now }),
    ).toEqual({ kind: "setup" });
  });
});

// A row filed for good collapses in place, then leaves (Phase 6 web-checkin
// nit: it left at once, so the list jumped instead of closing up).
describe("unplannedRows", () => {
  const a = { ...pharmacie, id: "a" as Id, date: "2026-12-08" as IsoDate };
  const b = { ...pharmacie, id: "b" as Id, date: "2026-12-09" as IsoDate };
  const known = new Map([
    ["a", a],
    ["b", b],
  ]);

  it("keeps an assigned row in its window and while it collapses, by date", () => {
    expect(
      unplannedRows([b], { a: { phase: "shown" } }, known).map((t) => t.id),
    ).toEqual(["a", "b"]);
    expect(
      unplannedRows([b], { a: { phase: "collapsing" } }, known).map(
        (t) => t.id,
      ),
    ).toEqual(["a", "b"]);
  });

  it("drops it once collapsed", () => {
    expect(
      unplannedRows([b], { a: { phase: "gone" } }, known).map((t) => t.id),
    ).toEqual(["b"]);
  });
});
