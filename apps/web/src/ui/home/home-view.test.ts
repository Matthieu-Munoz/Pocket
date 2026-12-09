import type {
  DueItem,
  Id,
  IsoDate,
  MonthInfo,
  MonthKey,
  MonthStartRule,
} from "@pocket/shared";
import { ApiError } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  barGeometry,
  countsForNote,
  homeHref,
  homeMonth,
  lineActivityHref,
  mayHaveLanded,
  planLineHref,
  splitFigures,
  unplannedActivityHref,
  upcomingItems,
  validateDefaults,
} from "./home-view";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;

const RULES: MonthStartRule[] = [{ fromMonth: m("2026-11"), startDay: 5 }];
const RANGE = { start: d("2026-12-05"), end: d("2027-01-04"), days: 31 };
const LINE = "11111111-1111-4111-8111-111111111111" as Id;
const ACCOUNT = "22222222-2222-4222-8222-222222222222" as Id;
const DEFAULT = "33333333-3333-4333-8333-333333333333" as Id;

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
  it("opens a line's operations for the month shown, over its dates", () => {
    expect(lineActivityHref(LINE, m("2026-12"), RANGE)).toBe(
      `/activity?month=2026-12&from=2026-12-05&to=2027-01-04&line=${LINE}`,
    );
  });

  it("opens hors plan the same way", () => {
    expect(unplannedActivityHref(m("2026-12"), RANGE)).toBe(
      "/activity?month=2026-12&from=2026-12-05&to=2027-01-04&unplanned=1",
    );
  });

  it("opens the line editor in Plan, on the month shown", () => {
    expect(planLineHref(LINE, m("2026-12"), m("2026-12"))).toBe(
      `/plan?line=${LINE}`,
    );
    expect(planLineHref(LINE, m("2027-01"), m("2026-12"))).toBe(
      `/plan?month=2027-01&line=${LINE}`,
    );
  });
});

describe("barGeometry (pocket-components § Line progress)", () => {
  it("under plan: the track is the plan, the fill is spent ÷ planned, no mark", () => {
    expect(barGeometry({ spent: 2200, planned: 3500, carried: 0 })).toEqual({
      fill: 2200 / 3500,
      mark: null,
      over: false,
      rollover: null,
    });
  });

  it("at plan: full, no stripes", () => {
    expect(barGeometry({ spent: 6000, planned: 6000, carried: 0 })).toEqual({
      fill: 1,
      mark: null,
      over: false,
      rollover: null,
    });
  });

  it("over plan: the track becomes spent, the mark sits at planned ÷ spent", () => {
    expect(barGeometry({ spent: 8000, planned: 6000, carried: 0 })).toEqual({
      fill: 0.75,
      mark: 0.75,
      over: true,
      rollover: null,
    });
  });

  it("rollover: the marker sits where the carried amount starts", () => {
    // Cadeaux: 120 € + 30 € carried, 45 € spent.
    expect(barGeometry({ spent: 4500, planned: 15000, carried: 3000 })).toEqual(
      { fill: 0.3, mark: null, over: false, rollover: 0.8 },
    );
  });

  it("zero plan: spent is all over, mark at the very start; nothing spent is an empty track", () => {
    expect(barGeometry({ spent: 3800, planned: 0, carried: 0 })).toEqual({
      fill: 0,
      mark: 0,
      over: true,
      rollover: null,
    });
    expect(barGeometry({ spent: 0, planned: 0, carried: 0 })).toEqual({
      fill: 0,
      mark: null,
      over: false,
      rollover: null,
    });
  });

  it("a refund that leaves the month negative draws an empty bar", () => {
    expect(barGeometry({ spent: -500, planned: 2500, carried: 0 }).fill).toBe(
      0,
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

describe("validateDefaults (patterns § À valider)", () => {
  it("prefills the planned amount, the due date when it has come, and the line's account", () => {
    expect(
      validateDefaults(item(), { defaultAccountId: ACCOUNT }, d("2026-12-10"), {
        defaultAccountId: DEFAULT,
      }),
    ).toEqual({ amount: 6800, date: d("2026-12-10"), accountId: ACCOUNT });
  });

  it("validating early dates it today, never in the future", () => {
    expect(
      validateDefaults(
        item({ dueDate: d("2026-12-28"), status: "upcoming" }),
        { defaultAccountId: null },
        d("2026-12-10"),
        { defaultAccountId: DEFAULT },
      ),
    ).toEqual({ amount: 6800, date: d("2026-12-10"), accountId: DEFAULT });
  });

  it("a passed due date stays the date", () => {
    expect(
      validateDefaults(
        item({ month: m("2026-11"), dueDate: d("2026-11-28") }),
        { defaultAccountId: null },
        d("2026-12-07"),
        { defaultAccountId: null },
      ),
    ).toEqual({ amount: 6800, date: d("2026-11-28"), accountId: null });
  });
});

describe("splitFigures: a helper's sentence with its figures marked for ink and pencil", () => {
  it("splits _64,30 € sur 155 € ce mois-ci_ around its two figures", () => {
    const text = "64,30 € sur 155 € ce mois-ci";
    expect(splitFigures(text, ["64,30 €", "155 €"])).toEqual([
      { text: "64,30 €", figure: 0 },
      { text: " sur ", figure: null },
      { text: "155 €", figure: 1 },
      { text: " ce mois-ci", figure: null },
    ]);
  });

  it("finds a repeated figure in order", () => {
    expect(splitFigures("5 € sur 5 €", ["5 €", "5 €"])).toEqual([
      { text: "5 €", figure: 0 },
      { text: " sur ", figure: null },
      { text: "5 €", figure: 1 },
    ]);
  });

  it("leaves the text whole when a figure isn't in it", () => {
    expect(splitFigures("Rien dépensé", ["5 €"])).toEqual([
      { text: "Rien dépensé", figure: null },
    ]);
  });
});

describe("countsForNote: _Compte pour_ when the date falls in another month", () => {
  it("says nothing when the date is in the item's month", () => {
    expect(countsForNote(d("2026-12-10"), m("2026-12"), RULES)).toBeNull();
  });

  it("names the item's month when the date is in another one", () => {
    // Novembre's salary validated on 7 décembre counts for novembre.
    expect(countsForNote(d("2026-12-07"), m("2026-11"), RULES)).toBe(
      "Compte pour novembre",
    );
  });
});

describe("mayHaveLanded (a non-idempotent write: retry only when it surely didn't land)", () => {
  it("no answer or a server error: the write may have landed", () => {
    expect(mayHaveLanded(new ApiError(0, "network", "x"))).toBe(true);
    expect(mayHaveLanded(new ApiError(500, "server", "x"))).toBe(true);
    expect(mayHaveLanded(new Error("fetch failed"))).toBe(true);
  });

  it("a refusal (4xx): nothing was written", () => {
    expect(mayHaveLanded(new ApiError(400, "invalid", "x"))).toBe(false);
    expect(mayHaveLanded(new ApiError(409, "conflict", "x"))).toBe(false);
    expect(mayHaveLanded(new ApiError(404, "not_found", "x"))).toBe(false);
  });
});
