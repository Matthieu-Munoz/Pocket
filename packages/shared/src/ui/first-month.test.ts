// What both apps say of a first month started from today's balances (owner
// round 4, Task E3), on the spec's worked example.
import { describe, expect, it } from "vitest";
import { addDays, type Id, type MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { closePreview, closeSnapshot } from "../engine/close";
import { openingOf } from "../engine/first-month";
import {
  DEC,
  d,
  exampleInput,
  ID,
  JAN,
  LINES,
  line,
  row,
  startOn,
} from "../engine/first-month.testkit";
import { leftToSpend } from "../engine/month";
import { planFor, planSummary } from "../engine/schedule";
import { exampleWorld as W } from "../fixtures/example-world";
import {
  recordsFromWorld,
  stateFromRecords,
} from "../fixtures/state-from-world";
import type { LocalState } from "../local/types";
import { closeEquation } from "./close";
import {
  beforeStartNote,
  FIRST_MONTH_COPY,
  openingLabel,
  restartOffer,
  sinceLabel,
  sinceMonth,
} from "./first-month";
import { breakdownRows } from "./home";
import { ignoredLines, planReceiptLabel } from "./plan-bands";
import { editorSummary } from "./schedule";

/** Plain spaces: the typography is checked once, below. */
const plain = (s: string) => s.replace(/[  ]/g, " ");
const TODAY = d("2026-12-15");
const started = exampleInput(DEC);
const usual = exampleInput(DEC, null);

describe("the strings", () => {
  it("name the start day", () => {
    expect(openingLabel(TODAY)).toBe("Sur tes comptes au 15 décembre");
    expect(openingLabel(d("2027-01-01"))).toBe(
      "Sur tes comptes au 1er janvier",
    );
    expect(sinceLabel(TODAY)).toBe("depuis le 15 décembre");
    expect(sinceMonth(DEC, started.rules)).toBe("depuis le 15 décembre");
    expect(sinceMonth(JAN, started.rules)).toBeNull();
    expect(sinceMonth(DEC, usual.rules)).toBeNull();
  });

  it("the copy of the step, the offer and Réglages", () => {
    const C = FIRST_MONTH_COPY;
    expect(
      [
        C.title,
        C.help,
        C.nothingLeft,
        C.balances,
        C.editBalance("Compte courant"),
        C.dueToday,
        C.editAmount("Téléphone"),
        C.amountTitle("Téléphone"),
        C.early(JAN),
        C.alreadyCounted(JAN),
        C.left,
        C.begin,
        C.offerTitle,
        C.offerText,
        C.offerAccept,
        C.offerLater,
        C.settingsTitle,
        C.settingsUntil(d("2027-01-04")),
        C.restart,
        C.restarted,
        C.undo,
        C.ignored,
      ].map(plain),
    ).toEqual([
      "Ce qui reste à venir ce mois-ci",
      "Décoche ce qui est déjà passé sur ton compte.",
      "Rien d’autre n’est prévu ce mois-ci.",
      "Sur tes comptes aujourd’hui",
      "Modifier le solde de Compte courant",
      "Coche-le s’il n’est pas encore passé.",
      "Modifier le montant de Téléphone",
      "Téléphone, ce mois-ci",
      "Déjà reçu pour janvier ?",
      "Déjà compté en janvier",
      "Reste à dépenser aujourd’hui",
      "Commencer",
      "Repartir de tes soldes d’aujourd’hui ?",
      "Ton mois part de ce que tu as sur tes comptes. Ton plan et tes opérations restent.",
      "Repartir",
      "Plus tard",
      "Repartir de tes soldes d’aujourd’hui",
      "Possible jusqu’au 4 janvier",
      "Repartir d’aujourd’hui",
      "Ton mois part d’aujourd’hui",
      "Annuler",
      "avant Pocket",
    ]);
    expect(C.offerTitle).toContain(" ?");
  });
});

describe("the note on a date before the start", () => {
  const SINCE = "2026-12-15T18:00:00.000Z";
  /** What Add says of a row on `lineId`, over `rows` (the edited one `stored`). */
  const said = (
    lineId: Id | null,
    over: { date?: string; month?: MonthKey; stored?: Transaction } = {},
    rows: Transaction[] = [],
    input = started,
  ) =>
    beforeStartNote(
      {
        date: d(over.date ?? "2026-12-12"),
        lineId,
        countsFor: over.month ?? DEC,
      },
      over.stored ?? null,
      { ...input, transactions: rows },
    );
  const NOTHING =
    "Avant le 15 décembre, c’est déjà dans tes soldes : ni ton reste à dépenser ni tes comptes ne changent.";
  const settled = (end: string) =>
    `Avant le 15 décembre, c’est déjà dans tes soldes : tes comptes ne changent pas, et ${end}.`;
  const PHONE = settled("Téléphone n’est plus à payer en décembre");

  it("nothing changes, and it is said only before the start", () => {
    const note = said(ID.courses);
    expect(plain(note ?? "")).toBe(
      "Avant le 15 décembre, c’est déjà dans tes soldes : ni ton reste à dépenser ni tes comptes ne changent.",
    );
    expect(note).toContain(" :");
    expect(plain(said(null) ?? "")).toBe(NOTHING);
    expect(said(ID.courses, { date: TODAY })).toBeNull();
    expect(said(ID.telephone, { date: TODAY })).toBeNull();
    expect(said(ID.courses, {}, [], usual)).toBeNull();
  });

  it("a dated line still to come: it no longer is, as left to spend shows", () => {
    expect(plain(said(ID.telephone) ?? "")).toBe(PHONE);
    expect(plain(said(ID.epargne) ?? "")).toBe(
      settled("Épargne n’est plus à verser en décembre"),
    );
    // Whatever was paid, the whole line is settled: 1 084 + 16 €.
    for (const amount of [1600, 1000, 2500]) {
      const late = row({
        date: d("2026-12-12"),
        lineId: ID.telephone,
        amount,
        createdAt: SINCE,
        beforePocket: true,
      });
      const after = exampleInput(DEC, undefined, { transactions: [late] });
      expect(leftToSpend(started, TODAY).leftToSpend).toBe(108400);
      expect(leftToSpend(after, TODAY).leftToSpend).toBe(110000);
      // Its own edit says it again, though its line is settled by now.
      expect(
        plain(said(ID.telephone, { stored: late }, [late], after) ?? ""),
      ).toBe(PHONE);
      // A second one changes nothing more.
      expect(plain(said(ID.telephone, {}, [late], after) ?? "")).toBe(NOTHING);
    }
  });

  it("the month it counts for is the one named", () => {
    expect(plain(said(ID.salaire, { month: JAN }) ?? "")).toBe(
      settled("Salaire n’est plus à recevoir en janvier"),
    );
  });

  it("a line with nothing left to come: nothing changes", () => {
    // Due before the start, unticked at the start, or paid since.
    expect(plain(said(ID.loyer) ?? "")).toBe(NOTHING);
    const unticked = exampleInput(
      DEC,
      startOn("2026-12-15", { passed: [ID.telephone] }),
    );
    expect(plain(said(ID.telephone, {}, [], unticked) ?? "")).toBe(NOTHING);
    const paid = row({
      date: TODAY,
      lineId: ID.telephone,
      amount: 1600,
      createdAt: SINCE,
    });
    expect(plain(said(ID.telephone, {}, [paid]) ?? "")).toBe(NOTHING);
    expect(
      plain(said(ID.telephone, {}, [{ ...paid, deletedAt: SINCE }]) ?? ""),
    ).toBe(PHONE);
  });

  it("not for a row typed before the start: its date no longer decides", () => {
    const old = row({ date: d("2026-12-10"), lineId: ID.courses });
    expect(said(ID.courses, { stored: old }, [old])).toBeNull();
  });
});

describe("the hero's details", () => {
  const rowsOf = (input: typeof started) =>
    breakdownRows(leftToSpend(input, TODAY), DEC, {
      kind: "current",
      rules: input.rules,
    }).rows;

  it("start with the opening, in place of an income of 0", () => {
    const rows = rowsOf(started);
    expect(rows.map((r) => [r.key, r.label, plain(r.text)])).toEqual([
      ["opening", "Sur tes comptes au 15 décembre", "1 200 €"],
      ["committed", "Dépenses à date fixe et épargne", "−116 €"],
      ["spent", "Déjà dépensé", "0 €"],
      ["left", "Reste à dépenser", "1 084 €"],
    ]);
    expect(rows[0]).toMatchObject({
      target: "plan",
      spoken: "Sur tes comptes au 15 décembre, 1200 euros.",
    });
  });

  it("keep the income still to come after it, and add up", () => {
    const rows = rowsOf(
      exampleInput(DEC, startOn("2026-12-15"), {
        transactions: [
          row({ date: d("2026-12-16"), type: "income", amount: 5000 }),
        ],
      }),
    );
    expect(rows.slice(0, 2).map((r) => [r.key, r.amount])).toEqual([
      ["opening", 120000],
      ["income", 5000],
    ]);
    const left = rows.at(-1)?.amount;
    expect(rows.slice(0, -1).reduce((sum, r) => sum + r.amount, 0)).toBe(left);
  });

  it("without a start, the rows they were", () => {
    expect(rowsOf(usual)).toEqual(
      breakdownRows(leftToSpend(usual, TODAY), DEC, { kind: "current" }).rows,
    );
    expect(rowsOf(usual)[0]?.key).toBe("income");
  });
});

describe("the close's equation", () => {
  const signed = (e: ReturnType<typeof closeEquation>) =>
    e.terms.reduce((s, t) => s + (t.sign === "+" ? t.amount : -t.amount), 0);

  it("starts with the opening and adds up", () => {
    const input = exampleInput(DEC, startOn("2026-12-15"), {
      transactions: [
        row({ date: d("2026-12-16"), amount: 4000, lineId: ID.courses }),
        row({ date: d("2026-12-20"), amount: 1600, lineId: ID.telephone }),
      ],
    });
    const snapshot = closeSnapshot(closePreview(input, []));
    const e = closeEquation(snapshot, DEC, input.rules);
    expect(e.terms[0]).toEqual({
      label: "Sur tes comptes au 15 décembre",
      amount: 120000,
      sign: "+",
    });
    expect(e.result).toBe(snapshot.leftover);
    expect(signed(e)).toBe(e.result);
    expect(e.spoken).toMatch(/^Sur tes comptes au 15 décembre 1200 euros, /);
  });

  it("a negative opening turns its operator around", () => {
    const input = exampleInput(DEC, startOn("2026-12-15", { opening: -3000 }));
    const e = closeEquation(
      closeSnapshot(closePreview(input, [])),
      DEC,
      input.rules,
    );
    expect(e.terms[0]).toMatchObject({ amount: 3000, sign: "−" });
    expect(signed(e)).toBe(e.result);
  });

  it("without a start, the terms they were", () => {
    const snapshot = closeSnapshot(closePreview(usual, []));
    expect(closeEquation(snapshot, DEC, usual.rules)).toEqual(
      closeEquation(snapshot, DEC),
    );
  });
});

describe("Plan", () => {
  it("the margin is opening + income − expenses, and says so", () => {
    const summary = planSummary(
      planFor(DEC, started),
      openingOf(DEC, started.rules),
    );
    expect(summary.margin).toBe(120000 + summary.income - summary.expenses);
    expect(planReceiptLabel(summary, started.rules)).toMatch(
      /^Sur tes comptes au 15 décembre 1200 euros, revenus prévus 0 euro, dépenses prévues /,
    );
    const plan = planSummary(planFor(DEC, usual));
    expect(planReceiptLabel(plan, usual.rules)).toBe(planReceiptLabel(plan));
  });

  it("ignoredLines: Salaire and Loyer at their usual amounts, in that month only", () => {
    expect(ignoredLines(LINES, DEC, started)).toEqual([
      { lineId: ID.salaire, amount: 240000, paid: false },
      { lineId: ID.loyer, amount: 78000, paid: false },
    ]);
    expect(ignoredLines(LINES, JAN, exampleInput(JAN))).toEqual([]);
    expect(ignoredLines(LINES, DEC, usual)).toEqual([]);
  });

  it("ignoredLines: one with a counted payment in the month is paid, at 0", () => {
    const rent = (over: object) =>
      row({ date: d("2026-12-15"), lineId: ID.loyer, amount: 78000, ...over });
    const listed = (over: object) =>
      ignoredLines(
        LINES,
        DEC,
        exampleInput(DEC, undefined, { transactions: [rent(over)] }),
      );
    const after = { createdAt: "2026-12-15T18:00:00.000Z" };
    const salary = { lineId: ID.salaire, amount: 240000, paid: false };
    expect(listed(after)).toEqual([
      salary,
      { lineId: ID.loyer, amount: 0, paid: true },
    ]);
    // Deleted, counted elsewhere, or held by the opening: in no total.
    const both = [salary, { lineId: ID.loyer, amount: 78000, paid: false }];
    expect(listed({ ...after, deletedAt: after.createdAt })).toEqual(both);
    expect(listed({ ...after, countsFor: JAN })).toEqual(both);
    expect(listed({})).toEqual(both);
  });

  it("the editor's sentence counts the weeks left of the first month", () => {
    const weekly = line({
      id: ID.extra,
      name: "Marché",
      kind: "spending",
      amount: 3500,
      frequency: "weekly",
      weekDay: 3,
    });
    const said = (input: typeof started) =>
      plain(editorSummary(weekly, { ...input, month: DEC, current: DEC }));
    // Wednesdays from the 15th: 16, 23, 30; from the 5th: 9 too.
    expect(said(started)).toContain("soit 105 € en décembre (3 mercredis)");
    expect(said(usual)).toContain("soit 140 € en décembre (4 mercredis)");
  });
});

describe("restartOffer", () => {
  // The example world from décembre on, set up the old way.
  const state = (): LocalState =>
    stateFromRecords(
      recordsFromWorld({
        ...W,
        rules: [{ fromMonth: DEC, startDay: 5 }],
        closes: [],
        carried: [],
        transactions: [],
        pendingTransfers: [],
      }),
    );

  it("on Home until _Plus tard_, in Réglages until the month ends", () => {
    const until = d("2027-01-04");
    expect(restartOffer(state(), TODAY, false)).toEqual({
      home: true,
      settings: { until },
    });
    expect(restartOffer(state(), until, true)).toEqual({
      home: false,
      settings: { until },
    });
    expect(restartOffer(state(), addDays(until, 1), false)).toEqual({
      home: false,
      settings: null,
    });
  });

  it("never once started", () => {
    const rules = [
      { fromMonth: DEC, startDay: 5, start: startOn("2026-12-15") },
    ];
    const s = stateFromRecords(
      recordsFromWorld({
        ...W,
        rules,
        closes: [],
        carried: [],
        transactions: [],
        pendingTransfers: [],
      }),
    );
    expect(restartOffer(s, TODAY, false)).toEqual({
      home: false,
      settings: null,
    });
  });
});
