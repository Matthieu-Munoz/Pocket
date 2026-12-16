import type {
  DueItem,
  Id,
  IsoDate,
  MonthInfo,
  MonthKey,
  MonthStartRule,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import {
  bannerShown,
  heroContributorHref,
  heroVoice,
  heroVoiceStart,
  homeHref,
  homeMonth,
  upcomingItems,
} from "./home-view";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;

const _RULES: MonthStartRule[] = [{ fromMonth: m("2026-11"), startDay: 5 }];
const RANGE = { start: d("2026-12-05"), end: d("2027-01-04"), days: 31 };
const LINE = "11111111-1111-4111-8111-111111111111" as Id;
const _ACCOUNT = "22222222-2222-4222-8222-222222222222" as Id;
const _DEFAULT = "33333333-3333-4333-8333-333333333333" as Id;

const item = (over: Partial<DueItem> = {}): DueItem => ({
  lineId: LINE,
  kind: "bill",
  month: m("2026-12"),
  dueDate: d("2026-12-10"),
  planned: 6800,
  actual: null,
  status: "due",
  automatic: false,
  transactionId: null,
  ...over,
});

describe("homeHref (home.md: `/` and `/?month=`)", () => {
  it("is `/` for the current month and carries any other", () => {
    expect(homeHref(m("2026-12"), m("2026-12"))).toBe("/");
    expect(homeHref(m("2026-11"), m("2026-12"))).toBe("/?month=2026-11");
  });
});

describe("homeMonth: the month the page shows", () => {
  const months = ([m("2026-11"), m("2026-12"), m("2027-01")] as MonthKey[]).map(
    (month): MonthInfo => ({
      month,
      range: RANGE,
      status: month === m("2026-11") ? "closed" : "open",
      current: month === m("2026-12"),
      lateChange: month === m("2026-11") ? -1200 : null,
    }),
  );

  it("takes `?month=` when it is in the switcher's range", () => {
    expect(homeMonth(m("2026-11"), months)?.month).toBe(m("2026-11"));
  });

  it("falls back to the current month for a missing, malformed or out-of-range month", () => {
    expect(homeMonth(undefined, months)?.month).toBe(m("2026-12"));
    expect(homeMonth("décembre", months)?.month).toBe(m("2026-12"));
    expect(homeMonth(m("2025-01"), months)?.month).toBe(m("2026-12"));
    expect(homeMonth([m("2027-01"), m("2026-11")], months)?.month).toBe(
      m("2027-01"),
    );
  });
});

describe("links out of Home (home.md § Interactions)", () => {
  it("opens a line's operations for the month shown, the rows that count for it", () => {
    expect(lineActivityHref(LINE, m("2026-12"))).toBe(
      `/activity?month=2026-12&period=counted&line=${LINE}`,
    );
  });

  it("opens hors plan on the rows counted for the month, whatever their dates", () => {
    expect(unplannedActivityHref(m("2026-12"))).toBe(
      "/activity?month=2026-12&period=counted&unplanned=1",
    );
  });

  it("the negative hero's named part opens its line, or hors plan, the same way (M1)", () => {
    expect(heroContributorHref("unplanned", m("2026-12"))).toBe(
      "/activity?month=2026-12&period=counted&unplanned=1",
    );
    expect(heroContributorHref(LINE, m("2026-12"))).toBe(
      `/activity?month=2026-12&period=counted&line=${LINE}`,
    );
  });
});

describe("upcomingItems: what À venir ce mois-ci lists", () => {
  it("keeps due and upcoming items in the engine's order, drops settled and skipped", () => {
    const due = [
      item({ dueDate: d("2026-12-05"), status: "settled", actual: 78000 }),
      item({ dueDate: d("2026-12-10"), status: "due" }),
      item({ dueDate: d("2026-12-12"), status: "upcoming", automatic: true }),
      item({ dueDate: d("2026-12-15"), status: "skipped", planned: 0 }),
      item({ dueDate: d("2026-12-28"), status: "upcoming" }),
    ];
    expect(upcomingItems(due).map((d) => d.dueDate)).toEqual([
      d("2026-12-10"),
      d("2026-12-12"),
      d("2026-12-28"),
    ]);
  });
});

describe("heroVoice: the hero speaks only after the user's own change", () => {
  const DEC = m("2026-12");
  const shown = (month: MonthKey, text: string) =>
    ({ kind: "shown", month, text }) as const;
  const changed = { kind: "changed" } as const;

  it("says nothing on arrival", () => {
    expect(heroVoiceStart(DEC, "785,65").said).toBe("");
  });

  it("a server answer that keeps the figure ends the wait (a move between spending lines)", () => {
    let v = heroVoiceStart(DEC, "785,65");
    v = heroVoice(v, changed);
    v = heroVoice(v, shown(DEC, "785,65"));
    v = heroVoice(v, { kind: "answered" });
    expect(v).toEqual({
      month: DEC,
      text: "785,65",
      expecting: false,
      said: "",
    });
    // A later figure nobody here changed stays silent.
    v = heroVoice(v, shown(DEC, "770,00"));
    expect(v.said).toBe("");
  });

  it("says the new figure once after a validate, skip, move or undo", () => {
    let v = heroVoiceStart(DEC, "785,65");
    v = heroVoice(v, changed);
    // The refresh hasn't come back yet: the same figure, nothing to say.
    v = heroVoice(v, shown(DEC, "785,65"));
    expect(v.said).toBe("");
    v = heroVoice(v, shown(DEC, "782,45"));
    expect(v.said).toBe("782,45");
    // Said once: the next figure without a change of the user's is silent.
    v = heroVoice(v, shown(DEC, "780,00"));
    expect(v.said).toBe("");
  });

  it("never speaks on a month switch, even right after a change", () => {
    let v = heroVoiceStart(DEC, "785,65");
    expect(heroVoice(v, shown(m("2027-01"), "582,35")).said).toBe("");
    v = heroVoice(v, changed);
    v = heroVoice(v, shown(m("2027-01"), "582,35"));
    expect(v.said).toBe("");
    // The switch drops the pending change: back on décembre, still silent.
    v = heroVoice(v, shown(DEC, "782,45"));
    expect(v.said).toBe("");
  });

  it("stays silent when the figure changes without the user", () => {
    const v = heroVoice(heroVoiceStart(DEC, "785,65"), shown(DEC, "770,00"));
    expect(v.said).toBe("");
  });
});

describe("bannerShown (home.md § Banners: ✕ until the state changes)", () => {
  it("shows unless closed for these very transfers", () => {
    expect(bannerShown("a:18000", null)).toBe(true);
    expect(bannerShown("a:18000", "a:18000")).toBe(false);
    expect(bannerShown("a:18000,b:25000", "a:18000")).toBe(true);
    expect(bannerShown("", null)).toBe(false);
  });
});
