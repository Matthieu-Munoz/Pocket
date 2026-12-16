// Setup's last step (owner round 4, design §1.3, §7): what `beginPreview`
// lists, what the person changed on it, and the body sent. The step's figure
// is `beginResult`'s, which is Home's next one, to the cent.
import {
  beginPreview,
  beginResult,
  type Id,
  type IsoDate,
  type MonthBegin,
  newId,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  type FirstMonthStore,
  firstMonthStore,
} from "../home/first-month-store";
import {
  amountOf,
  beginBody,
  beginStrip,
  beginTotal,
  emptyDraft,
  isTicked,
  lineText,
  stillPlanned,
} from "./begin";

const d = (date: string) => date as IsoDate;
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const nowOf = (today: IsoDate) => `${today}T10:00:00.000Z`;
const preview = (s: FirstMonthStore, today: IsoDate) =>
  beginPreview(s.store.state, today, nowOf(today));
const result = (s: FirstMonthStore, body: MonthBegin, today: IsoDate) =>
  beginResult(s.store.state, body, {
    today,
    now: nowOf(today),
    deviceId: newId(),
    newId,
  }).left;

/** The step's figure with `draft`, then _Commencer_: Home's. */
async function confirm(s: FirstMonthStore, body: MonthBegin, today: IsoDate) {
  const shown = result(s, body, today);
  await s.api.monthBegin({ body });
  expect(s.left(today)).toBe(shown);
  return shown;
}

describe("the worked example on the last step (§7)", () => {
  it("the 15th: Téléphone and Épargne to come, 1 084 − 203 of Courses = 881 €", async () => {
    const today = d("2026-12-15");
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    expect(
      step.lines.map((l) => [lineText(l), isTicked(l, emptyDraft)]),
    ).toEqual([
      ["Téléphone, le 20", true],
      ["Épargne, le 28", true],
    ]);
    expect(step.early).toEqual([]);
    expect(beginTotal(step, emptyDraft)).toBe(120000);
    expect(await confirm(s, beginBody(step, emptyDraft), today)).toBe(
      108400 - 20300,
    );
  });

  it("the 5th, the month's first day: every line, those of today unticked", async () => {
    const today = d("2026-12-05");
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    expect(
      step.lines.map((l) => [l.name, l.dueToday, isTicked(l, emptyDraft)]),
    ).toEqual([
      ["Salaire", true, false],
      ["Loyer", true, false],
      ["Téléphone", false, true],
      ["Épargne", false, true],
    ]);
    // The salary not there yet: ticked, it is still to come.
    const draft = { ...emptyDraft, ticks: new Map([[s.ids.salaire, true]]) };
    expect(result(s, beginBody(step, draft), today)).toBe(
      108400 + 240000 - 30000,
    );
    expect(await confirm(s, beginBody(step, emptyDraft), today)).toBe(
      108400 - 30000,
    );
  });

  it("4 January, the month's last day: nothing to come, the salary offered as early", async () => {
    const today = d("2027-01-04");
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    expect(step.lines).toEqual([]);
    expect(step.early.map((e) => [e.name, e.amount])).toEqual([
      ["Salaire", 240000],
    ]);
    expect(await confirm(s, beginBody(step, emptyDraft), today)).toBe(
      120000 - 1000,
    );
  });

  it("31 December: one of the last five days, a salary ticked leaves the figure", async () => {
    const today = d("2026-12-31");
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    expect(step.nextMonth).toBe("2027-01");
    expect(step.early.map((e) => e.lineId)).toEqual([s.ids.salaire]);
    const draft = {
      ...emptyDraft,
      balances: new Map<Id, number>([[s.ids.courant, 355000]]),
      early: new Map([[s.ids.salaire, true]]),
    };
    expect(beginTotal(step, draft)).toBe(360000);
    expect(await confirm(s, beginBody(step, draft), today)).toBe(120000 - 4800);
    // 4 January, the same month: the salary is January's, still in no figure.
    s.setToday(d("2027-01-04"));
    expect(s.left(d("2027-01-04"))).toBe(120000 - 4800);
  });
});

describe("what changes on the step", () => {
  const today = d("2026-12-15");

  it("the figure follows each tick, balance and amount", async () => {
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    const left = (draft: Partial<typeof emptyDraft>) =>
      result(s, beginBody(step, { ...emptyDraft, ...draft }), today);
    // Each less the 203 € Courses plans from the 15th.
    expect(left({ ticks: new Map([[s.ids.telephone, false]]) })).toBe(
      110000 - 20300,
    );
    expect(left({ balances: new Map([[s.ids.especes, 2000]]) })).toBe(
      105400 - 20300,
    );
    expect(left({ amounts: new Map([[s.ids.telephone, 2000]]) })).toBe(
      108000 - 20300,
    );
  });

  it("what the lines still plan makes the rows add up to the figure, and to Home's", async () => {
    const today = d("2026-12-15");
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    const changed = {
      ...emptyDraft,
      ticks: new Map([[s.ids.telephone, false]]),
      balances: new Map([[s.ids.especes, 2000]]),
      amounts: new Map([[s.ids.epargne, 15000]]),
    };
    const ctx = { today, now: nowOf(today), deviceId: newId(), newId };
    for (const draft of [emptyDraft, changed]) {
      const body = beginBody(step, draft);
      const planned = stillPlanned(s.store.state, body, ctx);
      // 300 € over 21 of the month's 31 days.
      expect(planned).toBe(20300);
      const rows = step.lines
        .filter((l) => isTicked(l, draft))
        .reduce(
          (sum, l) => sum + (l.kind === "income" ? 1 : -1) * amountOf(l, draft),
          beginTotal(step, draft),
        );
      expect(rows - planned).toBe(result(s, body, today));
    }
    await confirm(s, beginBody(step, changed), today);
  });

  it("the pinned figure: Il manque and a positive amount below zero", () => {
    expect(beginStrip(88100)).toEqual({
      label: "Reste à dépenser aujourd’hui",
      amount: 88100,
    });
    expect(beginStrip(0).label).toBe("Reste à dépenser aujourd’hui");
    expect(beginStrip(-5215)).toEqual({ label: "Il manque", amount: 5215 });
  });

  it("sends only what changed, and every balance", async () => {
    const s = await firstMonthStore(today);
    const step = preview(s, today);
    expect(
      beginBody(step, {
        ...emptyDraft,
        ticks: new Map([[s.ids.epargne, false]]),
        amounts: new Map([
          [s.ids.telephone, 2000],
          [s.ids.epargne, 5000],
        ]),
      }),
    ).toEqual({
      balances: [
        { accountId: s.ids.courant, balance: 115000 },
        { accountId: s.ids.especes, balance: 5000 },
      ],
      kept: [s.ids.telephone],
      amounts: [{ lineId: s.ids.telephone, amount: 2000 }],
      early: [],
    });
  });

  it("names the 1st as French does", () => {
    expect(plain(lineText({ name: "Impôts", dueDate: d("2027-01-01") }))).toBe(
      "Impôts, le 1er",
    );
  });
});
