import type {
  DueItem,
  Id,
  IsoDate,
  MonthInfo,
  MonthKey,
  MonthStartRule,
  Transaction,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { unplannedActivityHref } from "@/ui/activity/links";
import {
  bannerShown,
  barGeometry,
  countsForNote,
  heroContributorHref,
  heroVoice,
  heroVoiceStart,
  homeHref,
  homeMonth,
  lineActivityHref,
  planLineHref,
  splitFigures,
  twoLines,
  upcomingItems,
  upcomingPot,
  validateCorrection,
  validateDefaults,
  validatePotLine,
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

  it("opens hors plan on the rows counted for the month, whatever their dates", () => {
    expect(unplannedActivityHref(m("2026-12"))).toBe(
      "/activity?month=2026-12&period=counted&unplanned=1",
    );
  });

  it("the negative hero's named part opens its line, or hors plan, the same way (M1)", () => {
    expect(heroContributorHref("unplanned", m("2026-12"), RANGE)).toBe(
      "/activity?month=2026-12&period=counted&unplanned=1",
    );
    expect(heroContributorHref(LINE, m("2026-12"), RANGE)).toBe(
      `/activity?month=2026-12&from=2026-12-05&to=2027-01-04&line=${LINE}`,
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

describe("validateCorrection: a retry keeps the user's last edit", () => {
  const stored: Transaction = {
    id: "44444444-4444-4444-8444-444444444444" as Id,
    createdAt: "2026-12-10T09:00:00.000Z",
    updatedAt: "2026-12-10T09:00:00.000Z",
    type: "expense",
    amount: 7120,
    date: d("2026-12-10"),
    countsFor: m("2026-12"),
    accountId: ACCOUNT,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: LINE,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "due",
    occurrenceMonth: m("2026-12"),
    deletedAt: null,
    clientOpId: null,
  } as Transaction;

  it("asks nothing when the stored row has the form's values", () => {
    expect(
      validateCorrection(stored, {
        amount: 7120,
        date: d("2026-12-10"),
        accountId: ACCOUNT,
      }),
    ).toBeNull();
  });

  it("rewrites the stored row with the new amount, the rest kept", () => {
    expect(
      validateCorrection(stored, {
        amount: 7500,
        date: d("2026-12-10"),
        accountId: ACCOUNT,
      }),
    ).toEqual({
      type: "expense",
      amount: 7500,
      date: "2026-12-10",
      countsFor: "2026-12",
      accountId: ACCOUNT,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: LINE,
      description: null,
      name: null,
      emoji: null,
      paidFromPotId: null,
      tags: [],
    });
  });

  it("keeps a changed date too, still counting for the item's month", () => {
    const fix = validateCorrection(stored, {
      amount: 7120,
      date: d("2026-12-09"),
      accountId: ACCOUNT,
    });
    expect(fix).toMatchObject({ date: "2026-12-09", countsFor: "2026-12" });
  });

  it("never moves the row to another account (due/validate checks those, a plain upsert doesn't)", () => {
    // A savings line's pot in account B: validating from B is refused as
    // transferSameAccount, which PUT /api/transactions wouldn't catch.
    expect(
      validateCorrection(stored, {
        amount: stored.amount,
        date: stored.date,
        accountId: DEFAULT,
      }),
    ).toBeNull();
    expect(
      validateCorrection(stored, {
        amount: 7490,
        date: stored.date,
        accountId: DEFAULT,
      }),
    ).toMatchObject({ amount: 7490, accountId: ACCOUNT });
  });
});

describe("a pot-paid bill on Home (W2: patterns § Provision)", () => {
  const POT = "44444444-4444-4444-8444-444444444444" as Id;
  const pots = [
    { id: POT, name: "Provision assurance auto", available: 11668 },
  ];

  it("its upcoming row says which pot pays it", () => {
    expect(upcomingPot({ paidFromPotId: POT }, pots)).toEqual({
      text: "Payé avec la poche Provision assurance auto",
      spoken: "payé avec la poche Provision assurance auto",
    });
    expect(upcomingPot({ paidFromPotId: null }, pots)).toBe(null);
  });

  it("_Valider_'s line: what the pot covers, or the shortfall", () => {
    const pot = pots[0] ?? null;
    expect(validatePotLine(10000, pot)?.text).toBe(
      "100\u00a0€ à reprendre de la poche Provision assurance auto",
    );
    expect(validatePotLine(35000, pot)).toMatchObject({
      tone: "info",
      text: "La poche Provision assurance auto contient 116,68\u00a0€. Les 233,32\u00a0€ restants comptent dans ce mois.",
    });
    expect(validatePotLine(null, pot)).toBe(null);
    expect(validatePotLine(10000, null)).toBe(null);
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

describe("twoLines (home.md § Web: the one-transfer banner's two lines)", () => {
  it("splits where the longer line is the shortest, never inside an amount", () => {
    expect(twoLines("180\u00a0€ à reprendre de la poche Voyage")).toBe(
      "180\u00a0€ à reprendre\nde la poche Voyage",
    );
    expect(
      twoLines("1\u202f250,00\u00a0€ à reprendre de la poche Voyage"),
    ).toBe("1\u202f250,00\u00a0€ à reprendre\nde la poche Voyage");
    expect(twoLines("Un virement")).toBe("Un\nvirement");
  });

  it("one word stays whole", () => {
    expect(twoLines("Voyage")).toBe("Voyage");
    expect(twoLines("")).toBe("");
  });
});
