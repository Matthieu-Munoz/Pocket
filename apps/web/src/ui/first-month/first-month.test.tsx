// The first month, started from the balances on 15 December (owner round 4,
// design §1.2, §1.4): the same figures and words on Home, Plan, the close,
// Rapports, the check-in, the year grid, Add and Activité. The worked
// example: 1 200 € on the accounts, Téléphone 16 € and Épargne 100 € to come.
import {
  addBundle,
  type Cents,
  closePreviewOf,
  closeSnapshot,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type LocalState,
  type MonthKey,
  monthInputWithRules,
  NBSP,
  newId,
  reportsBundle,
  settingsResponseOf,
  type Transaction,
  yearGrid,
  yearGridColumns,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { planScreenData } from "@/app/(app)/plan/plan-data";
import { activityOnStore, listPage } from "@/ui/activity/activity-local";
import { EMPTY_QUERY } from "@/ui/activity/query";
import { rowView, segmentsText } from "@/ui/activity/rows";
import { spentByGroup } from "@/ui/activity/spent";
import { addDataFrom } from "@/ui/add/add-local";
import { addContext } from "@/ui/add/add-view";
import { beforeNote, editLimits, newDraft } from "@/ui/add/draft";
import { yearGridView } from "@/ui/ahead/year-grid-view";
import { checkInDataOf, checkInFigureTitle } from "@/ui/checkin/checkin-view";
import { closeTable } from "@/ui/close/close-view";
import { rowText } from "@/ui/plan/line-meta";
import { PlanSummaryFigures } from "@/ui/plan/plan-summary";
import { reportsPage } from "@/ui/reports/reports-view";
import { firstMonthWorld } from "./first-month.testing";

const { accounts: A, lines: L } = exampleIds;
const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-15" as IsoDate;
const START = {
  at: "2026-12-15T17:00:00.000Z" as IsoDateTime,
  day: TODAY,
  opening: 120000 as Cents,
  passed: [L.salaire as Id, L.loyer as Id],
  later: [],
  held: [],
};
const [sample] = exampleWorld.transactions.filter((t) => t.type === "expense");
if (!sample) throw new Error("no expense in the example world");
const tx = (over: Partial<Transaction>): Transaction => ({
  ...sample,
  id: newId(),
  countsFor: null,
  lineId: L.courses as Id,
  accountId: A.compteCourant as Id,
  potId: null,
  toAccountId: null,
  toPotId: null,
  paidFromPotId: null,
  source: "manual",
  beforePocket: false,
  deletedAt: null,
  tags: [],
  ...over,
});
/** Typed before the start, and since. */
const BEFORE = "2026-12-10T08:00:00.000Z" as IsoDateTime;
const SINCE = "2026-12-15T18:00:00.000Z" as IsoDateTime;
const old = tx({
  date: "2026-12-10" as IsoDate,
  amount: 4200,
  createdAt: BEFORE,
});
const late = tx({
  date: "2026-12-12" as IsoDate,
  amount: 1500,
  createdAt: SINCE,
  beforePocket: true,
});
const now = tx({ date: TODAY, amount: 2000, createdAt: SINCE });

const state: LocalState = stateFromWorld(
  firstMonthWorld({
    setupDoneAt: "2026-12-15T17:00:00.000Z",
    start: START,
    transactions: [old, late, now],
  }),
);
const input = monthInputWithRules(state, settingsResponseOf(state).rules, DEC);
const plain = (html: string) =>
  html.replace(/<[^>]+>/g, "").replace(/[  ]/g, " ");

describe("Plan's first month", () => {
  const { view, rules } = planScreenData(state, { today: TODAY, params: {} });
  it("the opening leads the receipt and is in the margin", () => {
    // Courses 300 € over 21 of the month's 31 days, 203 €.
    expect(view.summary).toEqual({
      opening: 120000,
      income: 0,
      expenses: 1600 + 10000 + 20300,
      margin: 120000 - 31900,
    });
    const text = plain(
      renderToStaticMarkup(
        <PlanSummaryFigures
          summary={view.summary}
          month={DEC}
          current={DEC}
          rules={rules}
        />,
      ),
    );
    expect(text).toContain(
      "Sur tes comptes au 15 décembre1 200,00 €Revenus prévus",
    );
    expect(text).toContain(
      "Sur tes comptes au 15 décembre 1200 euros, revenus",
    );
  });

  it("the lines the opening holds stay in their group, avant Pocket, in no total", () => {
    const rows = view.groups.flatMap((g) => g.rows);
    const rent = rows.find((r) => r.line.id === L.loyer);
    expect(rent).toMatchObject({ amount: 0, ignored: 78000, occurs: false });
    expect(rows.find((r) => r.line.id === L.telephone)).toMatchObject({
      amount: 1600,
      ignored: null,
    });
    if (!rent) return;
    const { label } = rowText(rent, { month: DEC, current: DEC });
    expect(plain(label)).toContain("780 euros");
    expect(label).toMatch(/avant Pocket/);
    expect(
      view.bands.reduce(
        (s, b) => s + b.groups.reduce((t, g) => t + g.total, 0),
        0,
      ),
    ).toBe(31900);
  });
});

describe("Plan's lines from before the start", () => {
  const rent = tx({
    date: TODAY,
    amount: 78000,
    lineId: L.loyer as Id,
    createdAt: SINCE,
  });
  const rowsOf = (s: LocalState, today: string) =>
    Object.fromEntries(
      planScreenData(s, {
        today: today as IsoDate,
        params: { month: DEC },
      }).view.groups.flatMap((g) =>
        g.rows.map((r) => [r.line.name, [r.amount, r.ignored ?? null]]),
      ),
    );
  const world = (transactions: Transaction[]) =>
    firstMonthWorld({
      setupDoneAt: "2026-12-15T17:00:00.000Z",
      start: START,
      transactions,
    });
  const stateOf = (transactions: Transaction[]) =>
    stateFromWorld(world(transactions));
  /** The same, décembre closed on 5 January. */
  const closedOf = (transactions: Transaction[]) => {
    const [close] = exampleWorld.closes;
    const preview = closePreviewOf(
      stateOf(transactions),
      DEC,
      "2027-01-05" as IsoDate,
    );
    if (!close || !preview || "error" in preview) throw new Error("no close");
    return stateFromWorld({
      ...world(transactions),
      closes: [
        {
          ...close,
          month: DEC,
          closedAt: "2027-01-05T10:00:00.000Z" as IsoDateTime,
          reopenedAt: null,
          lateChangesIn: {},
          snapshot: closeSnapshot(preview),
        },
      ],
    });
  };

  it("one with a counted payment stays listed, an ordinary one at 0", () => {
    expect(rowsOf(stateOf([rent]), TODAY)).toMatchObject({
      Salaire: [0, 240000],
      Loyer: [0, null],
      Téléphone: [1600, null],
    });
  });

  it("stay once the month is closed, in no total", () => {
    const s = closedOf([now]);
    const { view, closedMonths } = planScreenData(s, {
      today: "2027-01-06" as IsoDate,
      params: { month: DEC },
    });
    expect(closedMonths).toContain(DEC);
    expect(rowsOf(s, "2027-01-06")).toMatchObject({
      Salaire: [0, 240000],
      Loyer: [0, 78000],
      // Never paid: skipped at the close.
      Téléphone: [0, null],
    });
    expect(view.summary.expenses).toBe(20300);
    expect(view.groups.reduce((sum, g) => sum + g.total, 0)).toBe(20300);
    expect(view.bands.reduce((sum, b) => sum + b.subtotal, 0)).toBe(20300);
    expect(rowsOf(closedOf([rent]), "2027-01-06")).toMatchObject({
      Salaire: [0, 240000],
      Loyer: [0, null],
    });
  });
});

describe("the close, Rapports, the check-in, the year grid", () => {
  it("the close's equation starts with the opening", () => {
    const preview = closePreviewOf(state, DEC, "2027-01-05" as IsoDate);
    if (!preview || "error" in preview) throw new Error("no preview");
    const { equation } = closeTable(
      closeSnapshot(preview),
      exampleWorld.lines,
      DEC,
      undefined,
      input.rules,
    );
    expect(plain(equation.rows[0]?.label ?? "")).toBe(
      "Sur tes comptes au 15 décembre",
    );
    expect(plain(equation.rows[0]?.amount ?? "")).toBe("1 200,00 €");
  });

  it("Rapports: the month is named as partial in both reports", () => {
    const page = reportsPage(state, { today: TODAY });
    expect(page?.view.rows.at(-1)?.partial).toBe("depuis le 15 décembre");
    expect(page?.view.rows.slice(0, -1).every((r) => r.partial === null)).toBe(
      true,
    );
    expect(page?.view.months.at(-1)?.spoken).toContain(
      "Décembre, depuis le 15 décembre",
    );
    expect(page?.partial).toBe("depuis le 15 décembre");
    expect(reportsBundle(state, { today: TODAY })?.partial?.month).toBe(DEC);
  });

  it("the check-in says it beside the month's figure, its week from the start's day", () => {
    const data = checkInDataOf(state, {
      today: "2026-12-20" as IsoDate,
      now: new Date("2026-12-20T18:00:00.000Z"),
    });
    if (data.kind !== "review") throw new Error("no review");
    expect(checkInFigureTitle(DEC, data.rules)).toBe(
      "Reste à dépenser en décembre, depuis le 15 décembre",
    );
    expect(checkInFigureTitle("2027-01" as MonthKey, data.rules)).toBe(
      "Reste à dépenser en janvier",
    );
  });

  it("the year grid's column names it, seen and spoken", () => {
    const year = {
      year: 2026,
      columns: yearGridColumns(input, 2026, TODAY),
      rows: yearGrid(input, 2026, TODAY),
    };
    const view = yearGridView([year], {
      groups: input.groups,
      lines: input.lines,
      closes: [],
      rules: input.rules,
    });
    const dec = view.columns.find((c) => c.month === DEC);
    expect(dec?.since).toBe("depuis le 15 décembre");
    expect(dec?.spoken).toBe("Décembre, mois en cours, depuis le 15 décembre");
    expect(view.columns.filter((c) => c.since !== null)).toHaveLength(1);
  });
});

describe("Add, a date before the start", () => {
  const note = `Avant le 15 décembre, c’est déjà dans tes soldes${NBSP}: ni ton reste à dépenser ni tes comptes ne changent.`;
  const data = addDataFrom(addBundle(state, { today: TODAY }));
  const ctx = addContext(data);
  const draft = (date: string, line: string) => ({
    ...newDraft(ctx, { lineId: line as Id }),
    date: date as IsoDate,
  });
  const said = (date: string, stored: Transaction | null, line = L.courses) =>
    beforeNote(draft(date, line), stored, ctx, data.transactions);
  it("says the balances already hold it, for a new row and one typed since", () => {
    expect(said("2026-12-12", null)).toBe(note);
    expect(said(TODAY, null)).toBeNull();
    expect(said("2026-12-12", now)).toBe(note);
    // Typed before the start: its date changes nothing of what the balances hold.
    expect(said("2026-12-12", old)).toBeNull();
  });

  it("on a line still to come, says the line no longer is", () => {
    const phone = `Avant le 15 décembre, c’est déjà dans tes soldes${NBSP}: tes comptes ne changent pas, et Téléphone n’est plus à payer en décembre.`;
    expect(said("2026-12-12", null, L.telephone)).toBe(phone);
    expect(said("2026-12-12", now, L.telephone)).toBe(phone);
    // Loyer was due before the start: nothing to come.
    expect(said("2026-12-12", null, L.loyer)).toBe(note);
  });

  it("a row typed late is edited in full: its date is how it counts again", () => {
    expect(editLimits(late, input)?.fields).toBe("all");
    expect(editLimits({ ...late, createdAt: BEFORE }, input)?.fields).toBe(
      "amountAndLine",
    );
  });
});

describe("Activité", () => {
  const query = { ...EMPTY_QUERY };
  const world = activityOnStore(state, { ...query, month: DEC }, TODAY);
  it("a row from before the start reads Avant Pocket, once", () => {
    const meta = (t: Transaction) => segmentsText(rowView(t, world).secondary);
    expect(meta(old)).toContain("Avant Pocket");
    expect(meta(late).match(/Avant Pocket/g)).toHaveLength(1);
    expect(meta(now)).not.toContain("Avant Pocket");
    expect(rowView(old, world).label).toContain("avant Pocket");
  });

  it("isn't in the month's spending by group", () => {
    expect(spentByGroup(world.transactions, world)).toMatchObject({
      total: now.amount,
      groups: [{ amount: now.amount }],
    });
  });

  it("isn't in its line's list, whose rows are its total's", () => {
    const listed = activityOnStore(
      state,
      { ...query, month: DEC, period: "counted", lines: [L.courses as Id] },
      TODAY,
    );
    expect(listed.counted).toBe(DEC);
    expect(listed.transactions.map((t) => t.id)).toEqual([now.id]);
    expect(
      listPage(state, listed.request, DEC).transactions.map((t) => t.id),
    ).toEqual([now.id]);
  });
});
