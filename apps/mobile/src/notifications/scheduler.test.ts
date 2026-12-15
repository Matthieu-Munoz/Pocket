// The reminders' scheduler, pure (Phase 6 plan, Task N1; patterns.md §
// Notifications). Seed time: dimanche 13 décembre 2026, 19:05 Paris.
import {
  DEFAULT_REMINDERS,
  dailyReminder,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  type Reminders,
} from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type PlannedNotification,
  parisInstant,
  plan,
  REMINDER_HORIZON_DAYS,
  type SchedulerState,
} from "./scheduler";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
const at = (iso: string) => Date.parse(iso);

/** Sunday 13 December 2026, 19:05 Paris (18:05 UTC, winter time). */
const NOW = new Date("2026-12-13T18:05:00.000Z");
const RULES: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];
const CLOSED_NOVEMBER = [{ month: m("2026-11"), reopenedAt: null }];

function state(over: Partial<SchedulerState> = {}): SchedulerState {
  return {
    permission: "granted",
    setupDone: true,
    loggedToday: false,
    rules: RULES,
    accounts: [],
    closes: CLOSED_NOVEMBER,
    weekly: (day) => ({
      title: "Le point de la semaine",
      body: `Semaine du ${day}.`,
    }),
    scheduled: [],
    ...over,
  };
}

function only(kind: string, list: readonly PlannedNotification[]) {
  return list.filter((n) => n.id.startsWith(`${kind}:`));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("parisInstant", () => {
  it("reads a time as Paris wall time, winter and summer", () => {
    expect(parisInstant(d("2026-12-13"), "20:30")).toBe(
      at("2026-12-13T19:30:00.000Z"),
    );
    expect(parisInstant(d("2027-07-01"), "20:30")).toBe(
      at("2027-07-01T18:30:00.000Z"),
    );
  });

  it("across the spring and autumn changes", () => {
    // 28 March 2027: 02:00 → 03:00. 31 October 2027: 03:00 → 02:00.
    expect(parisInstant(d("2027-03-27"), "20:30")).toBe(
      at("2027-03-27T19:30:00.000Z"),
    );
    expect(parisInstant(d("2027-03-28"), "20:30")).toBe(
      at("2027-03-28T18:30:00.000Z"),
    );
    expect(parisInstant(d("2027-10-30"), "09:00")).toBe(
      at("2027-10-30T07:00:00.000Z"),
    );
    expect(parisInstant(d("2027-10-31"), "09:00")).toBe(
      at("2027-10-31T08:00:00.000Z"),
    );
  });
});

describe("plan: Rappel du soir", () => {
  it("every evening at the set time, today first, for the horizon", () => {
    const { schedule, cancel } = plan(DEFAULT_REMINDERS, state(), NOW);
    const daily = only("daily", schedule);
    expect(cancel).toEqual([]);
    expect(daily).toHaveLength(REMINDER_HORIZON_DAYS);
    expect(daily[0]).toEqual({
      id: "daily:2026-12-13",
      at: at("2026-12-13T19:30:00.000Z"),
      channel: "reminders",
      ...dailyReminder(),
      url: "pocket://ajouter",
    });
    expect(daily[1]?.id).toBe("daily:2026-12-14");
    expect(daily[1]?.at).toBe(at("2026-12-14T19:30:00.000Z"));
  });

  it("60 evenings ahead, so two months away from the app keep the nudge", () => {
    expect(REMINDER_HORIZON_DAYS).toBe(60);
    const { schedule } = plan(DEFAULT_REMINDERS, state(), NOW);
    const daily = only("daily", schedule);
    expect(daily.at(-1)).toMatchObject({
      id: "daily:2027-02-10",
      at: at("2027-02-10T19:30:00.000Z"),
    });
    // Far under Android's 500 alarms per app: the evenings, one weekly,
    // at most two closes.
    expect(schedule.length).toBeLessThanOrEqual(REMINDER_HORIZON_DAYS + 3);
  });

  it("skipped today once something is logged today, back tomorrow", () => {
    const { schedule } = plan(
      DEFAULT_REMINDERS,
      state({ loggedToday: true }),
      NOW,
    );
    const daily = only("daily", schedule);
    expect(daily[0]?.id).toBe("daily:2026-12-14");
    expect(daily.some((n) => n.id === "daily:2026-12-13")).toBe(false);
  });

  it("today's, already scheduled, is cancelled by a log (this phone or synced)", () => {
    const before = plan(DEFAULT_REMINDERS, state(), NOW).schedule;
    const after = plan(
      DEFAULT_REMINDERS,
      state({ loggedToday: true, scheduled: before }),
      NOW,
    );
    expect(after.cancel).toEqual(["daily:2026-12-13"]);
    // Tomorrow's evening was already there: nothing else changes but the
    // horizon's new last day.
    expect(after.schedule.map((n) => n.id)).toEqual([]);
  });

  it("a time already past today starts tomorrow", () => {
    const { schedule } = plan(
      { ...DEFAULT_REMINDERS, dailyTime: "19:00" },
      state(),
      NOW,
    );
    expect(only("daily", schedule)[0]?.id).toBe("daily:2026-12-14");
  });

  it("a changed time reschedules at once", () => {
    const before = plan(DEFAULT_REMINDERS, state(), NOW).schedule;
    const after = plan(
      { ...DEFAULT_REMINDERS, dailyTime: "21:15" },
      state({ scheduled: before }),
      NOW,
    );
    const daily = only("daily", after.schedule);
    expect(daily).toHaveLength(REMINDER_HORIZON_DAYS);
    expect(daily[0]?.at).toBe(at("2026-12-13T20:15:00.000Z"));
    expect(after.cancel).toEqual(daily.map((n) => n.id));
  });

  it("off: none", () => {
    const { schedule } = plan(
      { ...DEFAULT_REMINDERS, dailyEnabled: false },
      state(),
      NOW,
    );
    expect(only("daily", schedule)).toEqual([]);
  });
});

describe("plan: Le point de la semaine", () => {
  it("the next set day and time, its text frozen from the figures now", () => {
    const weekly = vi.fn((day: IsoDate) => ({
      title: "Le point de la semaine",
      body: `189 € dépensés cette semaine (${day}).`,
    }));
    const { schedule } = plan(DEFAULT_REMINDERS, state({ weekly }), NOW);
    // Sunday 19:00 has passed (19:05): next Sunday.
    expect(only("weekly", schedule)).toEqual([
      {
        id: "weekly:2026-12-20",
        at: at("2026-12-20T18:00:00.000Z"),
        channel: "reminders",
        title: "Le point de la semaine",
        body: "189 € dépensés cette semaine (2026-12-20).",
        url: "pocket://point",
      },
    ]);
    expect(weekly).toHaveBeenCalledWith("2026-12-20");
  });

  it("before the time on the day, today's", () => {
    const { schedule } = plan(
      DEFAULT_REMINDERS,
      state(),
      new Date("2026-12-13T17:59:00.000Z"),
    );
    expect(only("weekly", schedule)[0]?.at).toBe(
      at("2026-12-13T18:00:00.000Z"),
    );
  });

  it("a Monday reminder reviews the week before (its Sunday)", () => {
    const weekly = vi.fn((day: IsoDate) => ({ title: "T", body: day }));
    const { schedule } = plan(
      { ...DEFAULT_REMINDERS, weeklyDay: 1, weeklyTime: "08:00" },
      state({ weekly }),
      NOW,
    );
    expect(only("weekly", schedule)[0]).toMatchObject({
      id: "weekly:2026-12-14",
      at: at("2026-12-14T07:00:00.000Z"),
      body: "2026-12-13",
    });
  });

  it("rescheduled when the text changes (a sync, a save), left alone when it doesn't", () => {
    const first = plan(DEFAULT_REMINDERS, state(), NOW).schedule;
    const same = plan(DEFAULT_REMINDERS, state({ scheduled: first }), NOW);
    expect(same).toEqual({ cancel: [], schedule: [] });

    const changed = plan(
      DEFAULT_REMINDERS,
      state({
        scheduled: first,
        weekly: () => ({ title: "Le point de la semaine", body: "Autre." }),
      }),
      NOW,
    );
    expect(changed.cancel).toEqual(["weekly:2026-12-20"]);
    expect(changed.schedule).toEqual([
      expect.objectContaining({ id: "weekly:2026-12-20", body: "Autre." }),
    ]);
  });

  it("no figures yet (no data for that week): none", () => {
    const { schedule } = plan(
      DEFAULT_REMINDERS,
      state({ weekly: () => null }),
      NOW,
    );
    expect(only("weekly", schedule)).toEqual([]);
  });

  it("off: none", () => {
    const { schedule } = plan(
      { ...DEFAULT_REMINDERS, weeklyEnabled: false },
      state(),
      NOW,
    );
    expect(only("weekly", schedule)).toEqual([]);
  });
});

describe("plan: Clôture du mois", () => {
  it("09:00 on the next month's first day, for the month running now", () => {
    const { schedule } = plan(DEFAULT_REMINDERS, state(), NOW);
    // Décembre runs 5 déc. → 4 janv.: janvier starts on the 5th.
    expect(only("close", schedule)).toEqual([
      {
        id: "close:2026-12",
        at: at("2027-01-05T08:00:00.000Z"),
        channel: "close",
        title: "Décembre est terminé",
        body: "Clôture-le en 10 secondes.",
        url: "pocket://cloture",
      },
    ]);
  });

  it("on the new month's first morning, the month before if it isn't closed", () => {
    const early = new Date("2026-12-05T06:00:00.000Z"); // 07:00 Paris
    const open = plan(DEFAULT_REMINDERS, state({ closes: [] }), early);
    expect(only("close", open.schedule).map((n) => [n.id, n.at])).toEqual([
      ["close:2026-11", at("2026-12-05T08:00:00.000Z")],
      ["close:2026-12", at("2027-01-05T08:00:00.000Z")],
    ]);
    expect(open.schedule.find((n) => n.id === "close:2026-11")?.title).toBe(
      "Novembre est terminé",
    );
    // Closed already (from the web, say): not scheduled.
    const closed = plan(DEFAULT_REMINDERS, state(), early);
    expect(only("close", closed.schedule).map((n) => n.id)).toEqual([
      "close:2026-12",
    ]);
  });

  it("cancelled once the month is closed", () => {
    const early = new Date("2026-12-05T06:00:00.000Z");
    const before = plan(
      DEFAULT_REMINDERS,
      state({ closes: [] }),
      early,
    ).schedule;
    const after = plan(
      DEFAULT_REMINDERS,
      state({ scheduled: before, closes: CLOSED_NOVEMBER }),
      early,
    );
    expect(after).toEqual({ cancel: ["close:2026-11"], schedule: [] });
  });

  it("a reopened month counts as not closed", () => {
    const early = new Date("2026-12-05T06:00:00.000Z");
    const { schedule } = plan(
      DEFAULT_REMINDERS,
      state({
        closes: [{ month: m("2026-11"), reopenedAt: "2026-12-04T10:00:00Z" }],
      }),
      early,
    );
    expect(only("close", schedule).map((n) => n.id)).toContain("close:2026-11");
  });

  it("follows the start day: a month starting on the 1st", () => {
    const rules: MonthStartRule[] = [
      { fromMonth: m("2026-07"), startDay: 5 },
      { fromMonth: m("2027-02"), startDay: 1 },
    ];
    const january = new Date("2027-01-10T10:00:00.000Z");
    const { schedule } = plan(
      DEFAULT_REMINDERS,
      state({
        rules,
        closes: [{ month: m("2026-12"), reopenedAt: null }, ...CLOSED_NOVEMBER],
      }),
      january,
    );
    // Janvier runs 5 → 31 janvier; février starts on the 1st.
    expect(only("close", schedule)).toEqual([
      expect.objectContaining({
        id: "close:2027-01",
        at: at("2027-02-01T08:00:00.000Z"),
        title: "Janvier est terminé",
      }),
    ]);
  });

  it("never for a month before the first one", () => {
    const july = new Date("2026-07-05T06:00:00.000Z");
    const { schedule } = plan(DEFAULT_REMINDERS, state({ closes: [] }), july);
    expect(only("close", schedule).map((n) => n.id)).toEqual(["close:2026-07"]);
  });

  it("off: none", () => {
    const { schedule } = plan(
      { ...DEFAULT_REMINDERS, closeEnabled: false },
      state(),
      NOW,
    );
    expect(only("close", schedule)).toEqual([]);
  });
});

describe("plan: when nothing is scheduled", () => {
  const all: Reminders = DEFAULT_REMINDERS;

  it.each([
    ["denied", { permission: "denied" as const }],
    ["not asked yet", { permission: "undetermined" as const }],
    ["setup not finished", { setupDone: false }],
    ["no budget month yet", { rules: [] }],
  ])("%s: nothing, and what was scheduled goes", (_, over) => {
    const scheduled = plan(all, state(), NOW).schedule;
    const { schedule, cancel } = plan(all, state({ ...over, scheduled }), NOW);
    expect(schedule).toEqual([]);
    expect(cancel).toEqual(scheduled.map((n) => n.id));
  });

  it("everything off", () => {
    const { schedule } = plan(
      {
        ...all,
        dailyEnabled: false,
        weeklyEnabled: false,
        closeEnabled: false,
      },
      state(),
      NOW,
    );
    expect(schedule).toEqual([]);
  });
});

describe("plan: idempotent, and the phone's clock and zone", () => {
  it("the same inputs give no change", () => {
    const first = plan(DEFAULT_REMINDERS, state(), NOW);
    expect(first.schedule.length).toBeGreaterThan(0);
    expect(
      plan(DEFAULT_REMINDERS, state({ scheduled: first.schedule }), NOW),
    ).toEqual({ cancel: [], schedule: [] });
  });

  it("an unknown or past entry is cancelled", () => {
    const first = plan(DEFAULT_REMINDERS, state(), NOW).schedule;
    const stray: PlannedNotification = {
      id: "daily:2026-12-01",
      at: at("2026-12-01T19:30:00.000Z"),
      channel: "reminders",
      title: "x",
      body: "y",
      url: "pocket://ajouter",
    };
    const { cancel, schedule } = plan(
      DEFAULT_REMINDERS,
      state({ scheduled: [...first, stray] }),
      NOW,
    );
    expect(cancel).toEqual(["daily:2026-12-01"]);
    expect(schedule).toEqual([]);
  });

  it("a phone set to another time zone still fires at Paris's 20:30", () => {
    const paris = plan(DEFAULT_REMINDERS, state(), NOW);
    vi.stubEnv("TZ", "America/New_York");
    const elsewhere = plan(DEFAULT_REMINDERS, state(), NOW);
    expect(elsewhere).toEqual(paris);
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(300);
  });

  it("a DST week: every evening at 20:30 Paris across the change", () => {
    const { schedule } = plan(
      DEFAULT_REMINDERS,
      state(),
      new Date("2027-03-26T12:00:00.000Z"),
    );
    const daily = only("daily", schedule).slice(0, 4);
    expect(daily.map((n) => new Date(n.at).toISOString())).toEqual([
      "2027-03-26T19:30:00.000Z",
      "2027-03-27T19:30:00.000Z",
      "2027-03-28T18:30:00.000Z",
      "2027-03-29T18:30:00.000Z",
    ]);
  });

  it("the clock moved: what is now past isn't scheduled, the rest follows the new now", () => {
    const later = new Date("2026-12-16T21:00:00.000Z"); // Wednesday 22:00
    const before = plan(DEFAULT_REMINDERS, state(), NOW).schedule;
    const after = plan(DEFAULT_REMINDERS, state({ scheduled: before }), later);
    expect(after.cancel).toEqual(
      expect.arrayContaining([
        "daily:2026-12-13",
        "daily:2026-12-14",
        "daily:2026-12-15",
        "daily:2026-12-16",
      ]),
    );
    const daily = only("daily", after.schedule);
    expect(daily.map((n) => n.id)).toEqual([
      "daily:2027-02-11",
      "daily:2027-02-12",
      "daily:2027-02-13",
    ]);
  });
});

// Phase 7, R2: the scheduler across a zone change, the clock set to 2030
// and back, and Paris midnight on a budget month's first day.
describe("plan: hostile clocks (Phase 7)", () => {
  it("the zone changed between two runs (a flight): nothing cancelled, nothing added", () => {
    const first = plan(DEFAULT_REMINDERS, state(), NOW);
    vi.stubEnv("TZ", "Asia/Tokyo");
    expect(
      plan(DEFAULT_REMINDERS, state({ scheduled: first.schedule }), NOW),
    ).toEqual({ cancel: [], schedule: [] });
  });

  it("the clock set to 2030 and back: 2030's evenings go, today's horizon comes back whole", () => {
    const now = plan(DEFAULT_REMINDERS, state(), NOW).schedule;
    const in2030 = plan(
      DEFAULT_REMINDERS,
      state({ scheduled: now }),
      new Date("2030-06-15T10:00:00.000Z"),
    );
    const scheduled2030 = [
      ...now.filter((n) => !in2030.cancel.includes(n.id)),
      ...in2030.schedule,
    ];
    const back = plan(
      DEFAULT_REMINDERS,
      state({ scheduled: scheduled2030 }),
      NOW,
    );
    const after = [
      ...scheduled2030.filter((n) => !back.cancel.includes(n.id)),
      ...back.schedule,
    ];
    expect(after.map((n) => n.id).sort()).toEqual(now.map((n) => n.id).sort());
    expect(after.every((n) => n.at < at("2027-03-01T00:00:00.000Z"))).toBe(
      true,
    );
  });

  it("Paris midnight on janvier's first day (the 5th): the close reminder for décembre is that morning's, not the next", () => {
    const closes = [...CLOSED_NOVEMBER];
    const just = (iso: string) =>
      only(
        "close",
        plan(DEFAULT_REMINDERS, state({ closes }), new Date(iso)).schedule,
      ).map((n) => [n.id, new Date(n.at).toISOString()]);
    // 4 January 23:59:59 Paris: tomorrow 09:00.
    const before = just("2027-01-04T22:59:59.000Z");
    // 5 January 00:00 Paris: today 09:00, the same notification.
    const after = just("2027-01-04T23:00:00.000Z");
    const december = ["close:2026-12", "2027-01-05T08:00:00.000Z"];
    expect(before).toEqual([december]);
    // From midnight, janvier is the month running: its own reminder joins.
    expect(after).toEqual([
      december,
      ["close:2027-01", "2027-02-05T08:00:00.000Z"],
    ]);
  });
});
