// The two reports (reports.md § The example, § States, § Accessibility):
// report 1's months, scale, table and words; report 2's bars, sorted, with
// the plan tick, the overspend, Hors plan last and the total.
import {
  buildMonthInput,
  type Group,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthlyTotal,
  NBSP,
  planFor,
  type Transaction,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import {
  axisTicks,
  changedAfterClose,
  closedMonthChanged,
  currentPlanned,
  groupsReport,
  MONTHLY_COLUMNS,
  monthlyReport,
  monthSwitch,
  reportsPage,
  SERIES,
  SERIES_LOOK,
  SERIES_STRIPES,
} from "./reports-view";

// Audit round, lane web-months, Task WM2 (R1): report 1 answers _did I save
// money?_, so the answer leads (reports.md § Content hierarchy, 08-data-viz
// § Series colors).
describe("report 1 leads with the answer (R1)", () => {
  it("the table and the compact rows: Épargné and Reste du mois first, heavier; then Entrées and Dépenses", () => {
    expect(MONTHLY_COLUMNS.map((c) => [c.key, c.label, c.strong])).toEqual([
      ["saved", "Épargné", true],
      ["leftover", "Reste du mois", true],
      ["income", "Entrées", false],
      ["spending", "Dépenses", false],
    ]);
  });

  it("the chart: Entrées and Dépenses neutral, Épargné the only accent; the light Entrées with its outline edge", () => {
    expect(SERIES).toEqual(["income", "spending", "saved"]);
    expect(SERIES_LOOK).toEqual({
      income:
        "bg-outline-variant shadow-[inset_0_0_0_1px_var(--color-outline)]",
      spending: "bg-secondary",
      saved: "bg-group-mimosa-accent",
    });
  });

  it("Épargné alone is striped across its bar, so it isn't Dépenses in greyscale", () => {
    expect(Object.keys(SERIES_STRIPES)).toEqual(["saved"]);
    // The page shows between bands of the accent (3.6:1 on it), across the
    // bar: the plan's and the overspend's hatches run at 135 degrees.
    expect(SERIES_STRIPES.saved?.up.backgroundImage).toBe(
      "repeating-linear-gradient(to top, transparent 0 4px, var(--color-surface) 4px 6px)",
    );
    expect(SERIES_STRIPES.saved?.along.backgroundImage).toBe(
      "repeating-linear-gradient(to right, transparent 0 4px, var(--color-surface) 4px 6px)",
    );
  });
});

const m = (
  month: string,
  income: number,
  spending: number,
  saved: number,
  leftover: number | null,
  extra: Partial<MonthlyTotal> = {},
): MonthlyTotal => ({
  month: month as MonthKey,
  income,
  spending,
  saved,
  leftover,
  lateChange: null,
  current: false,
  ...extra,
});

/** reports.md's table. */
const MONTHS: MonthlyTotal[] = [
  m("2026-07", 258000, 214000, 44000, 14000),
  m("2026-08", 258000, 206283, 32917, 18800),
  m("2026-09", 258000, 234383, 42417, 9500),
  m("2026-10", 258000, 201983, 56017, 23100),
  m("2026-11", 258000, 210643, 45557, 12640, { lateChange: -1200 }),
  m("2026-12", 258000, 129070, 30000, null, { current: true }),
];
const PLANNED = { income: 258000, spending: 213983, saved: 32917 };

describe("monthlyReport", () => {
  const view = monthlyReport(MONTHS, PLANNED);

  it("one group of three bars per month, the current one with its plan outline", () => {
    expect(view.months.map((x) => x.label)).toEqual([
      "juil.",
      "août",
      "sept.",
      "oct.",
      "nov.",
      "déc.",
    ]);
    const dec = view.months[5];
    expect(dec?.current).toBe(true);
    expect(dec?.bars.map((b) => b.planned)).toEqual([
      258000 / view.max,
      213983 / view.max,
      32917 / view.max,
    ]);
    expect(view.months[0]?.bars.every((b) => b.planned === null)).toBe(true);
  });

  it("the scale covers the largest figure, plan included; at most 4 gridlines", () => {
    expect(view.max).toBeGreaterThanOrEqual(258000);
    expect(view.ticks.length).toBeLessThanOrEqual(4);
    expect(view.ticks[0]).toBe(0);
  });

  it("the table: exact figures, novembre marked changed after close, décembre en cours with no Reste du mois", () => {
    const nov = view.rows[4];
    expect(nov).toMatchObject({
      month: "Novembre",
      income: `2${" "}580,00${NBSP}€`,
      spending: `2${" "}106,43${NBSP}€`,
      saved: `455,57${NBSP}€`,
      leftover: `126,40${NBSP}€`,
      lateChange: `Modifié après clôture${NBSP}: −12${NBSP}€`,
    });
    expect(view.rows[5]).toMatchObject({
      month: "Décembre",
      current: true,
      leftover: null,
    });
  });

  it("words: the chart's summary label, each month's spoken figures, the selected month's sentence", () => {
    expect(view.summary).toBe(
      "Entrées, dépenses et épargne de juillet à décembre. Détail dans le tableau suivant.",
    );
    expect(view.months[4]?.spoken).toBe(
      "Novembre : entrées 2580 euros, dépenses 2106 euros 43, épargné 455 euros 57",
    );
    expect(view.months[4]?.sentence).toBe(
      `En novembre : 2${" "}580,00${NBSP}€ entrés, 2${" "}106,43${NBSP}€ dépensés, 455,57${NBSP}€ épargnés.`,
    );
    expect(view.months[4]?.href).toBe("/reports?month=2026-11#groups");
  });

  it("before the first close: empty", () => {
    expect(monthlyReport([MONTHS[5] as MonthlyTotal], PLANNED).empty).toBe(
      true,
    );
    expect(view.empty).toBe(false);
  });

  it("a negative leftover keeps its minus sign", () => {
    const neg = monthlyReport(
      [m("2026-07", 100000, 120000, 0, -2000)],
      PLANNED,
    );
    expect(neg.rows[0]?.leftover).toBe(`−20,00${NBSP}€`);
  });
});

describe("axisTicks", () => {
  it("round steps from 0", () => {
    expect(axisTicks(258000)).toEqual([0, 100000, 200000, 300000]);
    expect(axisTicks(0)).toEqual([0]);
  });
});

describe("currentPlanned", () => {
  it("décembre's plan: income, bills and spending, savings", () => {
    const world = buildMonthInput(W, "2026-12" as MonthKey);
    const p = currentPlanned(planFor("2026-12" as MonthKey, world));
    expect(p.income).toBe(258000);
    expect(p.saved).toBe(32917);
    expect(p.spending).toBeGreaterThan(0);
  });
});

const group = (id: Id, name: string, color: Group["color"]) =>
  ({ id, name, color, icon: "home" }) as Group;

describe("groupsReport", () => {
  const groups = [
    group(X.groups.logement, "Logement", "ardoise"),
    group(X.groups.courses, "Courses", "menthe"),
    group(X.groups.sante, "Santé", "lagon"),
  ];
  const lines = [
    { id: X.lines.loyer, groupId: X.groups.logement },
    { id: X.lines.electricite, groupId: X.groups.logement },
    { id: X.lines.courses, groupId: X.groups.courses },
  ];
  const view = groupsReport(
    {
      month: "2026-11" as MonthKey,
      groups: [
        { groupId: X.groups.courses, amount: 14130, planned: 15000 },
        { groupId: X.groups.sante, amount: 0, planned: 2500 },
        { groupId: X.groups.logement, amount: 85120, planned: 84800 },
      ],
      unplanned: 52405,
    },
    { groups, lines, changed: { lines: [], unplanned: true } },
  );

  it("sorted by real amount, Hors plan last whatever its amount", () => {
    expect(view.bars.map((b) => b.name)).toEqual([
      "Logement",
      "Courses",
      "Santé",
      "Hors plan",
    ]);
  });

  it("over plan: stripes past the tick and the sentence", () => {
    const logement = view.bars[0];
    expect(logement?.text).toBe(`851,20${NBSP}€ sur 848${NBSP}€`);
    expect(logement?.over).toBe(`3,20${NBSP}€ de plus que prévu`);
    expect(logement?.fill).toBeCloseTo(84800 / 85120, 5);
    expect(logement?.overWidth).toBeCloseTo(320 / 85120, 5);
    expect(logement?.tick).toBeCloseTo(84800 / 85120, 5);
    expect(logement?.spoken).toBe(
      "Logement, 851 euros 20 sur 848 euros prévus, 3 euros 20 de plus que prévu.",
    );
    expect(logement?.href).toBe(
      `/activity?month=2026-11&period=counted&line=${X.lines.loyer}&line=${X.lines.electricite}`,
    );
  });

  it("no spending: no bar, the label still says 0,00 € sur 25 €", () => {
    const sante = view.bars[2];
    expect(sante?.fill).toBe(0);
    expect(sante?.text).toBe(`0,00${NBSP}€ sur 25${NBSP}€`);
  });

  it("Hors plan: neutral, no tick, changed after close", () => {
    const hp = view.bars[3];
    expect(hp).toMatchObject({
      kind: "unplanned",
      tick: null,
      text: `524,05${NBSP}€`,
      changed: true,
      href: "/activity?month=2026-11&period=counted&unplanned=1",
    });
  });

  it("the total, hors plan included", () => {
    expect(view.total).toBe(
      `1${" "}516,55${NBSP}€ sur 1${" "}023${NBSP}€ prévus, hors plan compris`,
    );
  });
});

describe("monthSwitch", () => {
  it("between the first month and today's", () => {
    expect(
      monthSwitch(
        "2026-11" as MonthKey,
        "2026-07" as MonthKey,
        "2026-12" as MonthKey,
      ),
    ).toEqual({
      label: "Novembre",
      prev: "/reports?month=2026-10#groups",
      next: "/reports?month=2026-12#groups",
    });
    expect(
      monthSwitch(
        "2026-07" as MonthKey,
        "2026-07" as MonthKey,
        "2026-12" as MonthKey,
      ).prev,
    ).toBeNull();
  });
});

describe("changedAfterClose", () => {
  const close = {
    month: "2026-11" as MonthKey,
    closedAt: "2026-12-05T10:00:00.000Z",
  };
  const ctx = {
    rules: [{ fromMonth: "2026-07" as MonthKey, startDay: 5 }],
    lines: [],
    accounts: [],
  };
  const tx = (over: Partial<Transaction>) =>
    ({
      id: "t" as Id,
      type: "expense",
      date: "2026-12-03",
      countsFor: null,
      lineId: null,
      createdAt: "2026-12-08T10:00:00.000Z",
      deletedAt: null,
      ...over,
    }) as Transaction;

  it("a hors plan expense added after the close: Hors plan changed", () => {
    expect(changedAfterClose([tx({})], close, ctx)).toEqual({
      lines: [],
      unplanned: true,
    });
  });

  it("a line's row deleted after the close; rows of other months and rows from before don't count", () => {
    expect(
      changedAfterClose(
        [
          tx({
            lineId: X.lines.courses,
            createdAt: "2026-11-10T10:00:00.000Z",
            deletedAt: "2026-12-07T10:00:00.000Z",
          }),
          tx({ date: "2026-12-06" as IsoDate }),
          tx({ createdAt: "2026-11-10T10:00:00.000Z" }),
        ],
        close,
        ctx,
      ),
    ).toEqual({ lines: [X.lines.courses], unplanned: false });
  });
});

describe("closedMonthChanged (decision 3)", () => {
  const groups = [
    { id: X.groups.courses, name: "Courses", color: "green" },
    { id: X.groups.logement, name: "Logement", color: "blue" },
  ] as unknown as Group[];
  const lines = [
    { id: X.lines.courses, groupId: X.groups.courses },
    { id: X.lines.loyer, groupId: X.groups.logement },
  ];
  const report = {
    month: "2026-11" as MonthKey,
    groups: [
      { groupId: X.groups.courses, amount: 14130, planned: 15000 },
      { groupId: X.groups.logement, amount: 85120, planned: 84800 },
    ],
    unplanned: 51205,
  };

  it("a row added on Courses after the close: Courses unmarked (snapshot), Hors plan marked", () => {
    const changed = closedMonthChanged(
      { lines: [X.lines.courses], unplanned: false },
      false,
    );
    expect(changed).toEqual({ lines: [], unplanned: true });
    const view = groupsReport(report, { groups, lines, changed });
    expect(view.bars.find((b) => b.name === "Courses")?.changed).toBe(false);
    expect(view.bars.find((b) => b.name === "Logement")?.changed).toBe(false);
    expect(view.bars.find((b) => b.kind === "unplanned")?.changed).toBe(true);
  });

  it("no late row and nothing carried: nothing marked", () => {
    expect(closedMonthChanged({ lines: [], unplanned: false }, false)).toEqual({
      lines: [],
      unplanned: false,
    });
  });

  it("a late change carried from the month marks Hors plan", () => {
    expect(closedMonthChanged({ lines: [], unplanned: false }, true)).toEqual({
      lines: [],
      unplanned: true,
    });
  });
});

describe("reportsPage (the reports on the browser's store)", () => {
  const state = stateFromWorld(W);
  const today = "2026-12-10" as IsoDate;
  const flat = (t: string | null) => t?.replace(/[\u00a0\u202f]/g, " ");

  it("report 1: juillet to décembre, novembre's leftover and its late change", () => {
    const page = reportsPage(state, { today });
    if (!page) throw new Error("no reports");
    expect(page.range).toBe(6);
    expect(page.view.rows.map((r) => r.month)).toEqual([
      "Juillet",
      "Août",
      "Septembre",
      "Octobre",
      "Novembre",
      "Décembre",
    ]);
    const nov = page.view.rows.find((r) => r.monthKey === "2026-11");
    expect(flat(nov?.leftover ?? null)).toBe("126,40 €");
    expect(nov?.lateChange).not.toBeNull();
  });

  it("report 2: the last ended month by default, Hors plan marked changed after its close", () => {
    const page = reportsPage(state, { today });
    if (!page) throw new Error("no reports");
    expect(page.month).toBeNull();
    expect(page.groupsMonth).toBe("2026-11");
    expect(page.switcher.label).toBe("Novembre");
    expect(
      page.groupsView.bars.find((b) => b.kind === "unplanned")?.changed,
    ).toBe(true);
  });

  it("12 months and a month asked for; a month outside the budget is ignored", () => {
    const page = reportsPage(state, {
      today,
      range: "12",
      month: "2026-10",
    });
    expect(page?.range).toBe(12);
    expect(page?.month).toBe("2026-10");
    expect(page?.groupsMonth).toBe("2026-10");
    expect(reportsPage(state, { today, month: "2031-01" })?.month).toBeNull();
  });

  it("nothing before setup's start day", () => {
    expect(reportsPage(stateFromWorld({ ...W, rules: [] }), { today })).toBe(
      null,
    );
  });
});
