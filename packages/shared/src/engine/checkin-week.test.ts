// check-in lane (Phase 6): which week to review and when Home's banner shows
// (Phase 6 plan, Decisions "Which week, and the banner"; Review Focus 1).
import { describe, expect, it } from "vitest";
import type { Cents, IsoDate } from "../domain/primitives";
import { DEFAULT_REMINDERS, type Reminders } from "../domain/settings";
import { type DateRange, weekOf } from "./calendar";
import { checkInBanner, checkInWeek } from "./checkin";

/** A Paris wall-clock moment: `2026-12-13T19:05` (winter, UTC+1). */
const paris = (local: string, offset = "+01:00") =>
  new Date(`${local}:00${offset}`);
const day = (at: string) => at.slice(0, 10) as IsoDate;

const LAST = weekOf("2026-12-13" as IsoDate); // 7 → 13 décembre
const THIS = weekOf("2026-12-14" as IsoDate); // 14 → 20 décembre
const review = (week: DateRange, spent: Cents = 18900) => ({ week, spent });
const done = (week: DateRange) => [{ week: week.start }];
const at = (local: string) => ({ today: day(local), now: paris(local) });

describe("checkInWeek: which week to review", () => {
  const cases: [string, DateRange][] = [
    ["2026-12-13T19:05", LAST], // Sunday: the week ending today
    ["2026-12-14T00:00", LAST], // Monday: last week, if not done
    ["2026-12-14T23:59", LAST],
    ["2026-12-15T00:00", THIS], // Tuesday: the current week so far
    ["2026-12-17T12:00", THIS],
    ["2026-12-20T23:59", THIS],
  ];
  for (const [local, week] of cases) {
    it(`${local} → ${week.start}`, () => {
      const { today, now } = at(local);
      expect(checkInWeek(today, now, [])).toEqual(week);
    });
  }

  it("Monday with last week done: the current week so far", () => {
    const { today, now } = at("2026-12-14T09:00");
    expect(checkInWeek(today, now, done(LAST))).toEqual(THIS);
  });

  it("a done week of long ago changes nothing", () => {
    const { today, now } = at("2026-12-14T09:00");
    expect(
      checkInWeek(today, now, [{ week: "2026-11-30" as IsoDate }]),
    ).toEqual(LAST);
  });
});

describe("checkInBanner: from the reminder's day and time to the end of Monday", () => {
  const banner = (
    local: string,
    opts: {
      reminders?: Partial<Reminders>;
      checkIns?: { week: IsoDate }[];
      setupDay?: IsoDate | null;
      offset?: string;
    } = {},
  ) => {
    const now = paris(local, opts.offset);
    const reminders = { ...DEFAULT_REMINDERS, ...opts.reminders };
    const checkIns = opts.checkIns ?? [];
    const week = checkInWeek(day(local), now, checkIns);
    return checkInBanner(
      reminders,
      checkIns,
      now,
      review(week),
      opts.setupDay ?? null,
    );
  };
  const shown = { week: "2026-12-07", spent: 18900 };

  it("Sunday 19:04, before a 19:05 reminder: no banner; 19:05: the week ending today", () => {
    const reminders = { weeklyTime: "19:05" };
    expect(banner("2026-12-13T19:04", { reminders })).toBeNull();
    expect(banner("2026-12-13T19:05", { reminders })).toEqual(shown);
  });

  it("the default reminder, dimanche 19:00", () => {
    expect(banner("2026-12-13T18:59")).toBeNull();
    expect(banner("2026-12-13T19:00")).toEqual(shown);
    expect(banner("2026-12-13T23:59")).toEqual(shown);
  });

  it("Monday 23:59: still last week's; Tuesday 00:00: gone", () => {
    expect(banner("2026-12-14T00:00")).toEqual(shown);
    expect(banner("2026-12-14T23:59")).toEqual(shown);
    expect(banner("2026-12-15T00:00")).toBeNull();
  });

  it("not on the other days of the week", () => {
    for (const local of [
      "2026-12-08T20:00",
      "2026-12-11T19:30",
      "2026-12-12T23:59",
    ]) {
      expect(banner(local)).toBeNull();
    }
  });

  it("not when that week is done (on either app)", () => {
    const checkIns = done(LAST);
    expect(banner("2026-12-13T19:05", { checkIns })).toBeNull();
    expect(banner("2026-12-14T08:00", { checkIns })).toBeNull();
  });

  it("whether or not the weekly reminder is on", () => {
    expect(
      banner("2026-12-13T19:05", { reminders: { weeklyEnabled: false } }),
    ).toEqual(shown);
  });

  it("not before setup: no review, or a week that ended before the setup day", () => {
    const now = paris("2026-12-13T19:05");
    expect(checkInBanner(DEFAULT_REMINDERS, [], now, null)).toBeNull();
    expect(
      banner("2026-12-14T09:00", { setupDay: "2026-12-14" as IsoDate }),
    ).toBeNull();
    // Setup during the week: its first check-in is due.
    expect(
      banner("2026-12-13T19:05", { setupDay: "2026-12-09" as IsoDate }),
    ).toEqual(shown);
  });

  it("follows the day the owner chose: vendredi 18:00", () => {
    const reminders = { weeklyDay: 5, weeklyTime: "18:00" };
    expect(banner("2026-12-10T20:00", { reminders })).toBeNull();
    expect(banner("2026-12-11T17:59", { reminders })).toBeNull();
    expect(banner("2026-12-11T18:00", { reminders })).toEqual(shown);
    expect(banner("2026-12-12T09:00", { reminders })).toEqual(shown);
    expect(banner("2026-12-14T23:59", { reminders })).toEqual(shown);
    expect(banner("2026-12-15T00:00", { reminders })).toBeNull();
  });

  it("a Monday reminder reviews last week from its time to the end of Monday", () => {
    const reminders = { weeklyDay: 1, weeklyTime: "09:00" };
    expect(banner("2026-12-13T20:00", { reminders })).toBeNull();
    expect(banner("2026-12-14T08:59", { reminders })).toBeNull();
    expect(banner("2026-12-14T09:00", { reminders })).toEqual(shown);
    expect(banner("2026-12-15T09:00", { reminders })).toBeNull();
  });

  it("only with the review of that week", () => {
    const now = paris("2026-12-13T19:05");
    expect(checkInBanner(DEFAULT_REMINDERS, [], now, review(THIS))).toBeNull();
  });

  it("Paris time in summer too (UTC+2)", () => {
    const now = paris("2026-06-28T19:05", "+02:00");
    const week = weekOf("2026-06-28" as IsoDate);
    expect(
      checkInBanner(DEFAULT_REMINDERS, [], now, review(week, 500)),
    ).toEqual({ week: "2026-06-22", spent: 500 });
    const before = paris("2026-06-28T18:59", "+02:00");
    expect(
      checkInBanner(DEFAULT_REMINDERS, [], before, review(week, 500)),
    ).toBeNull();
  });
});
