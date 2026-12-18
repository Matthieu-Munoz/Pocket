// The first month on Android's screens, to the cent (owner round 4, design
// §1.4, §7): one store set up on its last step, read by Home, Plan, the
// close, the check-in, the coming months, Activité and Add.
import {
  countedRows,
  homeBundle,
  homeObjects,
  type Id,
  type IsoDate,
  type MonthBegin,
  type MonthKey,
  planBundle,
  type Transaction,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { localWeekReview } from "@/data/checkin";
import { upsertBody } from "@/data/test-fixtures";
import {
  monthTransactions,
  type RowContext,
  rowContext,
  rowText,
} from "../activity/days";
import { editedRow, startNote } from "../add/start-note";
import { savedLineLeft, savedMessage } from "../add/what-rows";
import { buildAhead } from "../ahead/ahead-model";
import { checkInView } from "../checkin/checkin-model";
import { buildCloseState } from "../close/close-bundle";
import {
  closedSummaryView,
  closeLinesView,
  stepLinesView,
} from "../close/close-model";
import { planContextOf, planView } from "../plan/plan-data";
import { type FirstMonthStore, firstMonthStore } from "./first-month-store";
import { localDataOf } from "./local-data";

const d = (date: string) => date as IsoDate;
const DEC = "2026-12" as MonthKey;

/** What a line's page counts in décembre: its counted rows on the line. */
const lineRows = (
  data: { transactions: Transaction[] },
  lineId: string,
  ctx: RowContext,
) =>
  monthTransactions(
    countedRows(data.transactions, ctx.counted),
    DEC,
    ctx.counted,
  ).filter((t) => t.lineId === lineId);
const JAN = "2027-01" as MonthKey;
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

const dataOf = (s: FirstMonthStore, today: IsoDate) =>
  localDataOf(s.store.state, today, `${today}T10:00:00.000Z`);
function home(s: FirstMonthStore, today: IsoDate) {
  const bundle = homeBundle(s.store.state, { today });
  if (bundle.kind !== "month") throw new Error("setup");
  const { forecast } = bundle.summary.figures;
  return { ...bundle, objects: homeObjects(s.store.state, bundle, forecast) };
}
function plan(s: FirstMonthStore, today: IsoDate, month = DEC) {
  const bundle = planBundle(s.store.state, { today, month });
  return planView(month, planContextOf(bundle, dataOf(s, today).transactions));
}

/** The example on its last step on `day`, confirmed as it opened. */
async function begun(
  day: string,
  body: (s: FirstMonthStore) => Partial<MonthBegin> = () => ({}),
) {
  const s = await firstMonthStore(d(day));
  await s.api.monthBegin({
    body: { ...s.untouched(d(day)), ...body(s) },
  });
  return s;
}
const addRow = (
  s: FirstMonthStore,
  id: string,
  fields: Parameters<typeof upsertBody>[0],
) =>
  s.store.run({
    type: "transaction.upsert",
    id: id as Id,
    body: upsertBody({
      accountId: s.ids.courant,
      lineId: s.ids.courses,
      ...fields,
    }),
  });
/** What Add holds of the row as it is typed. */
const noted = (date: string, lineId: Id) => ({
  date: d(date),
  lineId,
  countsFor: DEC,
});
const ROW = "01939a00-0000-7000-8000-00000000f001";
const LATE = "01939a00-0000-7000-8000-00000000f002";

/** _D’où vient ton reste_: what the month started from, then the figure. */
const breakdown = (s: FirstMonthStore, today: IsoDate) => {
  const { breakdown: rest } = home(s, today);
  const [planned] = rest?.rows ?? [];
  return [
    ...(planned?.details ?? []).map((r) => [r.label, plain(r.text)]),
    [rest?.total.label, plain(rest?.total.text ?? "")],
  ];
};

describe("Home (§7)", () => {
  it("the 15th: from 1 200 € on the accounts to 881 €, no ignored line", async () => {
    const today = d("2026-12-15");
    const s = await begun("2026-12-15");
    const model = home(s, today);
    expect(model.objects.figure.amount).toBe(88100);
    expect(breakdown(s, today)).toEqual([
      ["Sur tes comptes au 15 décembre", "+1 200 €"],
      ["Dépenses à date fixe", "−16 €"],
      ["Épargne", "−100 €"],
      ["Dépenses au fil du mois", "−203 €"],
      ["Reste à dépenser", "881,00 €"],
    ]);
    expect(
      model.objects.tickets?.days.flatMap((day) =>
        day.tickets.map((t) => t.name),
      ),
    ).toEqual(["Téléphone", "Épargne"]);
    // Courses: 21 of 31 days.
    expect(model.objects.lines.bars.map((bar) => bar.name)).toEqual([
      "Courses",
    ]);
  });

  it("the 5th, the first day: the whole month", async () => {
    const today = d("2026-12-05");
    const s = await begun("2026-12-05", (w) => ({
      kept: [w.ids.salaire, w.ids.loyer, w.ids.telephone, w.ids.epargne],
    }));
    expect(breakdown(s, today)).toEqual([
      ["Sur tes comptes au 5 décembre", "+1 200 €"],
      ["Revenus prévus", "+2 400 €"],
      ["Dépenses à date fixe", "−796 €"],
      ["Épargne", "−100 €"],
      ["Dépenses au fil du mois", "−300 €"],
      ["Reste à dépenser", "2 404,00 €"],
    ]);
  });

  it("4 January, the last day: what is on the accounts", async () => {
    const today = d("2027-01-04");
    const s = await begun("2027-01-04");
    expect(breakdown(s, today)).toEqual([
      ["Sur tes comptes au 4 janvier", "+1 200 €"],
      ["Dépenses au fil du mois", "−10 €"],
      ["Reste à dépenser", "1 190,00 €"],
    ]);
    expect(home(s, today).objects.tickets?.days).toEqual([]);
  });

  it("31 December then 4 January: the same opening, less what was spent", async () => {
    const s = await begun("2026-12-31");
    expect(s.left(d("2026-12-31"))).toBe(120000 - 4800);
    s.setToday(d("2027-01-04"));
    await addRow(s, ROW, { amount: 4250, date: d("2027-01-04") });
    expect(breakdown(s, d("2027-01-04"))).toEqual([
      ["Sur tes comptes au 31 décembre", "+1 200 €"],
      ["Dépenses au fil du mois", "−48 €"],
      // The 42,50 € was planned: it doesn't move what is left.
      ["Reste à dépenser", "1 152,00 €"],
    ]);
    // The next month is an ordinary one.
    expect(plan(s, d("2027-01-04"), JAN).summary).toEqual({
      income: 240000,
      expenses: 119600,
      margin: 120400,
    });
  });
});

describe("Plan", () => {
  it("starts from the opening; the ignored lines stay, in no total", async () => {
    const s = await begun("2026-12-15");
    const view = plan(s, d("2026-12-15"));
    expect(view.summary).toEqual({
      opening: 120000,
      income: 0,
      expenses: 1600 + 10000 + 20300,
      margin: 120000 - 1600 - 10000 - 20300,
    });
    const [section] = view.sections;
    expect(
      section?.rows.map((r) => [
        r.planned.line.name,
        r.planned.planned,
        r.ignored,
      ]),
    ).toEqual([
      ["Salaire", 240000, true],
      ["Loyer", 78000, true],
      ["Téléphone", 1600, false],
      ["Épargne", 10000, false],
      ["Courses", 20300, false],
    ]);
    expect(section?.total).toBe(1600 + 10000 + 20300);
    expect(view.bands.reduce((sum, b) => sum + b.subtotal, 0)).toBe(
      view.summary.expenses,
    );
    // Home's planned margin is Plan's.
    const b = homeBundle(s.store.state, { today: d("2026-12-15") });
    expect(b.kind === "month" && b.summary.plannedMargin).toBe(
      view.summary.margin,
    );
  });

  it("a line whose payment counts after all stays listed, an ordinary one", async () => {
    const s = await begun("2026-12-15");
    await addRow(s, ROW, {
      amount: 78000,
      lineId: s.ids.loyer,
      date: d("2026-12-15"),
    });
    const view = plan(s, d("2026-12-15"));
    const [section] = view.sections;
    // The payment due the 5th stays in the opening: nothing more is planned.
    expect(
      section?.rows.map((r) => [
        r.planned.line.name,
        r.planned.planned,
        r.ignored,
      ]),
    ).toEqual([
      ["Salaire", 240000, true],
      ["Loyer", 0, false],
      ["Téléphone", 1600, false],
      ["Épargne", 10000, false],
      ["Courses", 20300, false],
    ]);
    expect(section?.total).toBe(31900);
    expect(view.summary.expenses).toBe(31900);
    expect(s.left(d("2026-12-15"))).toBe(108400 - 78000 - 20300);
  });

  it("so does its group's only line, and as the month closed", async () => {
    const s = await begun("2026-12-15");
    const group = "01939a00-0000-7000-8000-00000000f010" as Id;
    const line = "01939a00-0000-7000-8000-00000000f011" as Id;
    await s.api.groupsCreate({
      body: { id: group, name: "Box", icon: "cottage", color: "ardoise" },
    } as never);
    await s.api.linesCreate({
      body: {
        id: line,
        groupId: group,
        name: "Garage",
        kind: "bill",
        amount: 5000,
        frequency: "monthly",
        dueDay: 6,
        startMonth: DEC,
      } as never,
    });
    const rows = (today: IsoDate) =>
      plan(s, today)
        .sections.find((x) => x.group.id === group)
        ?.rows.map((r) => [r.planned.planned, r.ignored]);
    expect(rows(d("2026-12-15"))).toEqual([[5000, true]]);
    await addRow(s, ROW, {
      amount: 5000,
      lineId: line,
      date: d("2026-12-15"),
    });
    expect(rows(d("2026-12-15"))).toEqual([[0, false]]);
    s.setToday(d("2027-01-06"));
    const out = await s.store.run({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(out).not.toHaveProperty("error");
    expect(rows(d("2027-01-06"))).toEqual([[0, false]]);
  });

  it("the ignored lines stay once the month is closed", async () => {
    const s = await begun("2026-12-15");
    s.setToday(d("2027-01-06"));
    const out = await s.store.run({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(out).not.toHaveProperty("error");
    const view = plan(s, d("2027-01-06"));
    expect(
      view.sections[0]?.rows.map((r) => [
        r.planned.line.name,
        r.planned.planned,
        r.ignored,
      ]),
    ).toEqual([
      ["Salaire", 240000, true],
      ["Loyer", 78000, true],
      // Never paid: skipped at the close.
      ["Téléphone", 0, false],
      ["Épargne", 0, false],
      ["Courses", 20300, false],
    ]);
    expect(view.sections[0]?.total).toBe(20300);
  });

  it("no start, no ignored line", async () => {
    const s = await firstMonthStore(d("2026-12-15"), { old: true });
    const view = plan(s, d("2026-12-15"));
    expect(view.summary).not.toHaveProperty("opening");
    expect(view.sections.flatMap((x) => x.rows).some((r) => r.ignored)).toBe(
      false,
    );
  });
});

describe("the close, the check-in and the coming months", () => {
  it("the close starts from the opening and says since when", async () => {
    const s = await begun("2026-12-15");
    await addRow(s, ROW, { amount: 4250, date: d("2026-12-15") });
    const later = d("2027-01-06");
    s.setToday(later);
    const state = buildCloseState(s.store.state, later, DEC);
    if (state.kind !== "open") throw new Error(state.kind);
    const { lines, groups, rules } = dataOf(s, later);
    const view = stepLinesView(state.preview, {
      lines,
      groups,
      rules,
      firstMonth: state.firstMonth,
      overrides: [],
    });
    expect(plain(view.range)).toBe("5 déc. → 4 janv. · depuis le 15 décembre");
    // _Inclut ce qui s’est passé avant Pocket_ isn't true of it.
    expect(view.note).toBeNull();
    expect(view.equation.terms[0]).toMatchObject({
      label: "Sur tes comptes au 15 décembre",
      sign: null,
    });
    expect(plain(view.equation.terms[0]?.amount ?? "")).toBe("1 200,00 €");
    expect(plain(view.equation.result)).toBe("1 157,50 €");
    const names = view.sections.flatMap((x) => x.rows).map((r) => r.name);
    expect(names).not.toContain("Salaire");
    expect(names).not.toContain("Loyer");
  });

  it("a closed month's summary says it too, and its Plan keeps its lines", async () => {
    const s = await begun("2026-12-15");
    const later = d("2027-01-06");
    s.setToday(later);
    const out = await s.store.run({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(out).not.toHaveProperty("error");
    const data = dataOf(s, later);
    const state = buildCloseState(s.store.state, later, DEC);
    if (state.kind !== "closed") throw new Error(state.kind);
    const view = closedSummaryView(state.close, {
      ...data,
      firstMonth: state.firstMonth,
      lateChange: state.lateChange,
    });
    expect(view.lines.note).toBe("Depuis le 15 décembre");
    expect(view.lines.equation.terms[0]?.label).toBe(
      "Sur tes comptes au 15 décembre",
    );
  });

  it("a first month with no start keeps its note", async () => {
    const s = await firstMonthStore(d("2026-12-15"), { old: true });
    s.setToday(d("2027-01-06"));
    const state = buildCloseState(s.store.state, d("2027-01-06"), DEC);
    if (state.kind !== "open") throw new Error(state.kind);
    const view = closeLinesView(state.preview, {
      ...dataOf(s, d("2027-01-06")),
      firstMonth: state.firstMonth,
    });
    expect(view.note).toBe("Inclut ce qui s’est passé avant Pocket.");
    expect(plain(view.range)).toBe("5 déc. → 4 janv.");
  });

  it("the check-in has Home's figure, and says since when", async () => {
    const today = d("2026-12-20");
    const s = await begun("2026-12-15");
    s.setToday(today);
    const data = dataOf(s, today);
    const review = localWeekReview(data, today);
    if (!review) throw new Error("no review");
    const { month } = checkInView(review, data, today);
    expect(month.leftToSpend).toBe(s.left(today));
    expect(month.title).toBe(
      "Reste à dépenser en décembre, depuis le 15 décembre",
    );
  });

  it("the coming months start with the next one: none is partial here", async () => {
    const today = d("2026-12-15");
    const s = await begun("2026-12-15");
    expect(buildAhead(s.store.state, today)?.ahead.months[0]?.month).toBe(JAN);
  });
});

describe("a row from before the start", () => {
  const today = d("2026-12-15");

  it("reads _Avant Pocket_ in Activité, and isn't in its line's list", async () => {
    const s = await begun("2026-12-15");
    await addRow(s, ROW, { amount: 4250, date: today });
    await addRow(s, LATE, { amount: 3000, date: d("2026-12-12") });
    // Courses had planned it: 203 € less, with or without the 42,50 € spent.
    expect(s.left(today)).toBe(108400 - 20300);
    const data = dataOf(s, today);
    const ctx = rowContext(data, today);
    const late = data.transactions.find((t) => t.id === LATE);
    if (!late) throw new Error("no row");
    expect(rowText(late, ctx).spoken).toMatch(/avant Pocket/i);
    expect(lineRows(data, s.ids.courses, ctx).map((t) => t.id)).toEqual([ROW]);
  });

  it("so does one typed before a restart, with its account's balance kept", async () => {
    const s = await firstMonthStore(today, { old: true });
    await addRow(s, ROW, { amount: 4250, date: today });
    s.wait();
    await s.api.monthBegin({ body: s.untouched(today) });
    const data = dataOf(s, today);
    const ctx = rowContext(data, today);
    const row = data.transactions.find((t) => t.id === ROW);
    if (!row) throw new Error("no row");
    expect(row.beforePocket).toBe(false);
    expect(rowText(row, ctx).spoken).toMatch(/avant Pocket/i);
    expect(lineRows(data, s.ids.courses, ctx)).toEqual([]);
    // The restart's own corrections are from today, not before.
    for (const tx of data.transactions.filter((t) => t.type === "adjustment"))
      expect(rowText(tx, ctx).spoken).not.toMatch(/avant Pocket/i);
  });

  it("Add says so for a date before the start, and only then", async () => {
    const s = await begun("2026-12-15");
    const data = dataOf(s, today);
    const note =
      "Avant le 15 décembre, c’est déjà dans tes soldes : ni ton reste à dépenser ni tes comptes ne changent.";
    const said = (date: string, lineId: Id) =>
      plain(startNote(noted(date, lineId), undefined, data) ?? "");
    expect(said("2026-12-14", s.ids.courses)).toBe(note);
    expect(said("2026-12-14", s.ids.loyer)).toBe(note);
    // Still to come: it no longer is, and left to spend says so too.
    expect(said("2026-12-12", s.ids.telephone)).toBe(
      "Avant le 15 décembre, c’est déjà dans tes soldes : tes comptes ne changent pas, et Téléphone n’est plus à payer en décembre.",
    );
    await addRow(s, LATE, {
      amount: 1000,
      lineId: s.ids.telephone,
      date: d("2026-12-12"),
    });
    expect(s.left(today)).toBe(110000 - 20300);
    expect(startNote(noted(today, s.ids.courses), undefined, data)).toBeNull();
  });

  it("the snackbar after it gives no figure: the line's hasn't moved", async () => {
    const s = await begun("2026-12-15");
    const data = dataOf(s, today);
    const courses = () =>
      home(s, today).summary.lines.find((l) => l.lineId === s.ids.courses);
    const before = courses();
    /** The row as Add's message reads it, before the save. */
    const typed = (date: string) =>
      ({
        ...upsertBody({
          accountId: s.ids.courant,
          lineId: s.ids.courses,
          amount: 3000,
          date: d(date),
        }),
        id: LATE as Id,
        createdAt: `${today}T18:00:00.000Z`,
        updatedAt: `${today}T18:00:00.000Z`,
        deletedAt: null,
        source: "manual",
        occurrenceMonth: null,
        beforePocket: false,
      }) as unknown as Transaction;
    const late = typed("2026-12-12");
    const left = savedLineLeft(data, late, today);
    expect(left).toBeNull();
    expect(savedMessage({ tx: late, lineName: "Courses", left })).toBe(
      "Dépense enregistrée",
    );
    expect(savedLineLeft(data, typed("2026-12-15"), today)).toBe(17300);
    await addRow(s, LATE, { amount: 3000, date: d("2026-12-12") });
    expect(courses()).toEqual(before);
  });

  it("the edit form: a row typed since, not one typed before a restart", async () => {
    const s = await firstMonthStore(today, { old: true });
    await addRow(s, ROW, { amount: 4250, date: d("2026-12-12") });
    await s.api.monthBegin({ body: s.untouched(today) });
    s.setToday(d("2026-12-16"));
    await addRow(s, LATE, { amount: 3000, date: d("2026-12-12") });
    const data = dataOf(s, d("2026-12-16"));
    const row = (id: string) => data.transactions.find((t) => t.id === id);
    // Its effect on the balances stays: the sentence would be false.
    expect(
      startNote(noted("2026-12-12", s.ids.courses), row(ROW), data),
    ).toBeNull();
    expect(
      startNote(noted("2026-12-12", s.ids.courses), row(LATE), data),
    ).not.toBeNull();
    // A late row is edited like any other: its date corrected, it counts.
    expect(row(LATE)?.beforePocket).toBe(true);
    expect(editedRow(row(LATE), data)?.beforePocket).toBe(false);
  });

  it("an income received early keeps its short form", async () => {
    const s = await begun("2026-12-31", (w) => ({
      early: [{ lineId: w.ids.salaire, amount: 100000 }],
    }));
    const data = dataOf(s, d("2026-12-31"));
    const row = data.transactions.find((t) => t.lineId === s.ids.salaire);
    expect(editedRow(row, data)?.beforePocket).toBe(true);
    expect(startNote(noted("2026-12-31", s.ids.salaire), row, data)).toBeNull();
  });
});
