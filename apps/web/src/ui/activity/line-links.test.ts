// A line's list holds what its total counts (owner round 4, Task T1): the
// list Home's, the close's, the year's and Rapports' links open has the rows
// that count for the month, whatever their dates, and adds up to the figure.
import {
  type Cents,
  closeBundle,
  closeSnapshot,
  type Id,
  type IsoDate,
  type LocalState,
  lineHeaderBundle,
  type MonthKey,
  monthSummaryOf,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import {
  ownMonthExpense,
  ownMonthWorld,
} from "@pocket/shared/fixtures/own-month";
import {
  recordsFromWorld,
  stateFromRecords,
} from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { closeTable } from "@/ui/close/close-view";
import { addressParams } from "@/ui/pocket/address";
import { activityOnStore } from "./activity-local";
import { lineActivityHref, linesActivityHref } from "./links";
import { EMPTY_QUERY, parseActivityQuery, queryOf } from "./query";
import { rowView, segmentsText } from "./rows";

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const TODAY = "2027-01-10" as IsoDate;
const COURSES = X.lines.courses as Id;
const id = (n: number) =>
  `0193a5b2-7c00-7000-8000-f0000000040${n}` as ReturnType<
    typeof ownMonthExpense
  >["id"];

/** 12 € on 3 January _Compte pour décembre_, a 3 € refund of it, 7 € of janvier's own. */
const rows = [
  ownMonthExpense({
    id: id(1),
    date: "2027-01-03" as IsoDate,
    amount: 1200,
    countsFor: DEC,
  }),
  {
    ...ownMonthExpense({
      id: id(2),
      date: "2027-01-06" as IsoDate,
      amount: 300,
      countsFor: DEC,
    }),
    type: "refund" as const,
  },
  ownMonthExpense({ id: id(3), date: "2027-01-07" as IsoDate, amount: 700 }),
];

const worlds: [string, LocalState][] = [
  [
    "the budget on the 1st",
    (() => {
      const world = ownMonthWorld(null);
      return stateFromRecords(
        recordsFromWorld({
          ...world,
          rules: world.rules.map((r) => ({ ...r, startDay: 1 })),
          transactions: [...world.transactions, ...rows],
        }),
      );
    })(),
  ],
  [
    "the line's account on its own month",
    (() => {
      const world = ownMonthWorld(2);
      return stateFromRecords(
        recordsFromWorld({
          ...world,
          transactions: [...world.transactions, ...rows],
        }),
      );
    })(),
  ],
];

/** What Activité reads of a link. */
function linkQuery(href: string) {
  const { search, hash } = new URL(href, "https://pocket.test");
  return queryOf({ params: addressParams(search, hash), q: "" });
}

describe.each(worlds)("Courses' links, %s", (_name, state) => {
  const open = (href: string) => activityOnStore(state, linkQuery(href), TODAY);
  const spentIn = (month: MonthKey): Cents | undefined =>
    lineHeaderBundle(state, { today: TODAY, lineId: COURSES, month })?.progress
      .spent;

  it("décembre's list holds the 12 €, its refund, and adds up to the line's figure", () => {
    const list = open(lineActivityHref(COURSES, DEC));
    const ids = list.pocket.rows.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining([id(1), id(2)]));
    expect(ids).not.toContain(id(3));
    expect(list.pocket.total).toBe(spentIn(DEC));
  });

  it("janvier's doesn't, and adds up too", () => {
    const list = open(lineActivityHref(COURSES, JAN));
    expect(list.pocket.rows.map((t) => t.id)).toEqual([id(3)]);
    expect(list.pocket.total).toBe(spentIn(JAN));
    const home = monthSummaryOf(state, JAN, TODAY)?.lines.find(
      (l) => l.lineId === COURSES,
    );
    expect(list.pocket.total).toBe(home?.spent);
  });

  it("is the pocket's one-line state, not a search (WT2): the line's name and what's left", () => {
    const list = open(lineActivityHref(COURSES, DEC));
    expect(list.searching).toBe(false);
    expect(list.pocket.label).toBe("Courses");
    expect(list.pocket.hint).toMatch(/^(il reste|il restait|.* de trop$)/);
  });

  it("draws the whole month's bar and breakdown, the line in focus, as a press on its part does (WT2)", () => {
    const list = open(lineActivityHref(COURSES, DEC));
    const pressed = activityOnStore(
      state,
      { ...EMPTY_QUERY, month: DEC, focus: COURSES },
      TODAY,
    );
    const keys = (s: { key: string }[]) => s.map((x) => x.key).sort();
    expect(list.pocket.segments.length).toBeGreaterThan(1);
    expect(keys(list.pocket.segments)).toEqual(keys(pressed.pocket.segments));
    expect(keys(list.pocket.bills)).toEqual(keys(pressed.pocket.bills));
    // The line's part is its figure; the list keeps its rows only.
    expect(list.pocket.segments.find((x) => x.key === COURSES)?.amount).toBe(
      spentIn(DEC),
    );
    expect(list.pocket.rows.every((t) => t.lineId === COURSES)).toBe(true);
    expect(list.pocket.total).toBe(spentIn(DEC));
  });

  it("the close's row opens the rows its Réel counts", () => {
    const close = closeBundle(state, { today: TODAY, month: DEC });
    if (close.kind !== "open") throw new Error(close.kind);
    const snapshot = closeSnapshot(close.preview);
    const href = closeTable(snapshot, close.lines, DEC)
      .kinds.flatMap((k) => [...k.shown, ...k.hidden])
      .find((r) => r.lineId === COURSES)?.href;
    expect(href).toBe(lineActivityHref(COURSES, DEC));
    expect(open(href as string).pocket.total).toBe(
      snapshot.lines.find((l) => l.lineId === COURSES)?.actual,
    );
  });
});

describe("the row of 3 January", () => {
  it("keeps Compte pour décembre (the budget's 3 January is janvier)", () => {
    const list = activityOnStore(
      worlds[0]?.[1] as LocalState,
      { ...EMPTY_QUERY, month: DEC, period: "counted", lines: [COURSES] },
      TODAY,
    );
    const row = list.transactions.find((t) => t.id === id(1));
    if (!row) throw new Error("no row");
    expect(segmentsText(rowView(row, list).secondary)).toContain(
      "Compte pour décembre",
    );
  });
});

describe("a group's link, several lines", () => {
  it("holds each line's rows once: its total is the lines' spent together", () => {
    for (const [name, state] of worlds) {
      const lines = monthSummaryOf(state, DEC, TODAY)?.lines ?? [];
      const spending = lines.filter((l) => l.spent > 0).slice(0, 3);
      expect(spending.length, name).toBeGreaterThan(1);
      const list = activityOnStore(
        state,
        parseActivityQuery({
          month: DEC,
          period: "counted",
          line: spending.map((l) => l.lineId),
        }),
        TODAY,
      );
      expect(list.summary?.amount, name).toBe(
        spending.reduce((sum, l) => sum + l.spent, 0),
      );
    }
  });
});

describe("the links' shape", () => {
  it("Home's, the check-in's and the close's name the line as the pocket's focus, never line=", () => {
    expect(lineActivityHref("a" as Id, DEC)).toBe(
      "/activity?month=2026-12&period=counted#focus=a",
    );
    expect(lineActivityHref("a" as Id, DEC)).not.toContain("line=");
    // One line from a group: the same one-line state.
    expect(linesActivityHref(["a" as Id], DEC)).toBe(
      lineActivityHref("a" as Id, DEC),
    );
  });

  it("several lines (Rapports, the year) name the month by the rows it counts, then the lines", () => {
    expect(linesActivityHref(["a" as Id, "b" as Id], DEC)).toBe(
      "/activity?month=2026-12&period=counted#line=a&line=b",
    );
    // A group or a total with no line: the month's own list.
    expect(linesActivityHref([], DEC)).toBe("/activity?month=2026-12");
  });
});

describe("an old line link (line=, one line, the counted month)", () => {
  it("opens the same one-line state as the new one (WT2)", () => {
    const old = parseActivityQuery({
      month: DEC,
      period: "counted",
      line: COURSES,
    });
    const now = linkQuery(lineActivityHref(COURSES, DEC));
    expect(old).toEqual(now);
    expect(
      linkQuery(`/activity?month=${DEC}&period=counted#line=${COURSES}`),
    ).toEqual(now);
  });
});
