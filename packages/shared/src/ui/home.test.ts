// The wording Home shows and speaks, once for both apps (lane home-shared,
// phase 3 Task H1). Values from home.md, pocket-components and 09-content on
// the example world (Thursday 10 December 2026), with the engine's real
// figures.
import { describe, expect, it } from "vitest";
import type { LeftToSpend, LineProgress } from "../api/months";
import type { MonthClose } from "../domain/months";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { budgetMonthRange } from "../engine/calendar";
import { closePreview } from "../engine/close";
import { tx } from "../engine/close.testkit";
import {
  dueItems,
  leftToSpend,
  lineProgress,
  moveSources,
} from "../engine/month";
import { planFor, planSummary } from "../engine/schedule";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  bannerFor,
  breakdownRows,
  dueSkippedMessage,
  dueValidatedMessage,
  type HeroInput,
  HOME_COPY,
  heroView,
  homeMonthKind,
  lineProgressView,
  lineRowMeta,
  moveButtonLabel,
  movedMessage,
  moveSheetView,
  unplannedView,
  upcomingView,
} from "./home";

/** U+00A0, before `:` and `€`. */
const NB = " ";
/** U+202F, thousands. */
const NN = " ";
/** U+2212, the real minus. */
const MINUS = "−";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;
const DEC = m("2026-12");
const NOV = m("2026-11");
const JAN = m("2027-01");
const TODAY = d(W.today);
const L = X.lines;
const input = buildMonthInput(W, DEC);
const figures = leftToSpend(input, TODAY);
const progress = lineProgress(input, TODAY);
const due = dueItems(input, TODAY);
const novClose = W.closes.find((c) => c.month === NOV) as MonthClose;
const pots = W.pots.map((p) => ({ id: p.id, name: p.name }));

const line = (id: Id) => {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return found;
};
const progressOf = (id: Id) => {
  const found = progress.find((p) => p.lineId === id);
  if (!found) throw new Error(`no progress ${id}`);
  return found;
};
const dueOf = (id: Id) => {
  const found = due.find((x) => x.lineId === id);
  if (!found) throw new Error(`no due item ${id}`);
  return found;
};

/** The hero of décembre on the 10th, with `f` over the real figures. */
const hero = (over: Partial<HeroInput> = {}, f: Partial<LeftToSpend> = {}) =>
  heroView({
    kind: "current",
    month: DEC,
    range: input.range,
    figures: { ...figures, ...f },
    plannedMargin: 0,
    close: null,
    lateChange: null,
    pots,
    ...over,
  });

describe("homeMonthKind", () => {
  const open = { current: false, status: "open" as const };
  it("names the month the hero shows", () => {
    expect(homeMonthKind(DEC, { current: true, status: "open" }, TODAY)).toBe(
      "current",
    );
    expect(
      homeMonthKind(NOV, { current: false, status: "closed" }, TODAY),
    ).toBe("closed");
    expect(homeMonthKind(NOV, open, TODAY)).toBe("pastOpen");
    expect(homeMonthKind(JAN, open, TODAY)).toBe("future");
  });

  it("places a month whose start is still ahead in today's calendar month as future", () => {
    // 3 January 2027 is in décembre's budget month (5 déc. → 4 janv.).
    expect(homeMonthKind(JAN, open, d("2027-01-03"))).toBe("future");
    expect(homeMonthKind(m("2026-11"), open, d("2027-01-03"))).toBe("pastOpen");
  });
});

describe("heroView (home.md § States, pocket-components § Hero amount)", () => {
  it("positive: the swipe, per day and this week, and the spoken label", () => {
    const v = hero();
    expect(v).toMatchObject({
      label: "Reste à dépenser",
      amount: 78565,
      text: `785,65${NB}€`,
      look: "swipe",
      sentence: null,
      status: null,
      lateChange: null,
      button: null,
      hint: "Voir le détail",
    });
    expect(v.summary).toEqual({
      // 507,85 ÷ 26, × 4 ÷ 26
      perDay: `19,53${NB}€`,
      week: `78,13${NB}€`,
      spoken: "19 euros 53 par jour, 78 euros 13 cette semaine.",
    });
    expect(v.spoken).toBe(
      `Reste à dépenser${NB}: 785 euros 65, jusqu’au 4 janvier.`,
    );
  });

  it("keeps the cents at ,00 so the width doesn't jump", () => {
    expect(hero({}, { leftToSpend: 50000 }).text).toBe(`500,00${NB}€`);
    expect(hero({}, { leftToSpend: 123456 }).text).toBe(`1${NN}234,56${NB}€`);
  });

  it("zero: no swipe, the sentence, figures at 0,00 €", () => {
    const v = hero({}, { leftToSpend: 0, perDay: 0, leftThisWeek: 0 });
    expect(v).toMatchObject({
      text: `0,00${NB}€`,
      look: "ink",
      sentence: "Plus rien à dépenser jusqu’au 4 janvier.",
      button: null,
    });
    expect(v.summary).toMatchObject({
      perDay: `0,00${NB}€`,
      week: `0,00${NB}€`,
    });
    expect(v.spoken).toBe(
      `Reste à dépenser${NB}: 0 euro. Plus rien à dépenser jusqu’au 4 janvier.`,
    );
  });

  it("negative: the real minus, the sentence, the move button, no figures", () => {
    const v = hero({}, { leftToSpend: -4800, perDay: 0, leftThisWeek: 0 });
    expect(v).toMatchObject({
      amount: -4800,
      text: `${MINUS}48,00${NB}€`,
      look: "over",
      summary: null,
      sentence: `48${NB}€ de plus que le plan ce mois-ci.`,
      button: "move",
      shortfall: 4800,
    });
    expect(v.spoken).toBe(
      `Reste à dépenser${NB}: moins 48 euros. 48 euros de plus que le plan ce mois-ci.`,
    );
  });

  it("last day of the month: per day is the whole forecast, this week hidden", () => {
    const last = d("2027-01-04");
    const v = hero({}, leftToSpend(input, last));
    expect(v.summary?.perDay).toBe(`507,85${NB}€`);
    expect(v.summary?.week).toBeNull();
    expect(v.summary?.spoken).toBe("507 euros 85 par jour.");
  });

  it("last day of the week (a Sunday): this week hidden too", () => {
    const sunday = leftToSpend(input, d("2026-12-13"));
    expect(sunday.daysLeftInWeek).toBe(1);
    expect(hero({}, sunday).summary?.week).toBeNull();
  });

  it("first month: the hero is unchanged by before-Pocket entries", () => {
    const v = hero({}, { beforePocketSpent: 27670 });
    expect(v.text).toBe(`785,65${NB}€`);
    expect(v.look).toBe("swipe");
  });

  it("closed, sent to a pot: Reste du mois, the status line, the late change", () => {
    const v = hero({
      kind: "closed",
      month: NOV,
      range: budgetMonthRange(NOV, W.rules),
      close: novClose,
      lateChange: -1200,
    });
    expect(v).toMatchObject({
      label: "Reste du mois",
      amount: 12640,
      text: `126,40${NB}€`,
      look: "ink",
      summary: null,
      sentence: null,
      status: "Clôturé, envoyé à la poche Voyage",
      lateChange: `Modifié après clôture${NB}: ${MINUS}12${NB}€`,
      button: null,
    });
    expect(v.spoken).toBe(
      `Reste du mois de novembre${NB}: 126 euros 40. Clôturé, envoyé à la poche Voyage. Modifié après clôture${NB}: moins 12 euros.`,
    );
  });

  it("closed, kept for the next month, and covered from a pot", () => {
    const kept = { ...novClose, leftoverChoice: { kind: "carry" as const } };
    expect(hero({ kind: "closed", month: NOV, close: kept }).status).toBe(
      "Clôturé, gardé pour décembre",
    );
    const covered: MonthClose = {
      ...novClose,
      leftoverChoice: { kind: "pot", potId: X.pots.provision },
      snapshot: { ...novClose.snapshot, leftover: -3332 },
    };
    const v = hero({ kind: "closed", month: NOV, close: covered });
    expect(v.status).toBe(
      "Clôturé, couvert par la poche Provision assurance auto",
    );
    expect(v.text).toBe(`${MINUS}33,32${NB}€`);
    // A closed month is settled: no overspend swipe.
    expect(v.look).toBe("ink");
    expect(v.lateChange).toBeNull();
  });

  it("closed with nothing left over: Clôturé alone", () => {
    const zero: MonthClose = {
      ...novClose,
      leftoverChoice: null,
      snapshot: { ...novClose.snapshot, leftover: 0 },
    };
    expect(hero({ kind: "closed", month: NOV, close: zero }).status).toBe(
      "Clôturé",
    );
  });

  it("past month not closed: no swipe, no figures, no button", () => {
    const nov = buildMonthInput(W, NOV);
    const v = hero(
      { kind: "pastOpen", month: NOV, range: nov.range },
      { leftToSpend: 12000 },
    );
    expect(v).toMatchObject({
      label: "Reste à dépenser",
      text: `120,00${NB}€`,
      look: "ink",
      summary: null,
      sentence: null,
      button: null,
    });
    expect(v.spoken).toBe(`Reste à dépenser en novembre${NB}: 120 euros.`);
  });

  it("past month not closed, negative: the sentence names the month", () => {
    const v = hero({ kind: "pastOpen", month: NOV }, { leftToSpend: -4800 });
    // The same hatched swipe as the current month's (round 2, item 7).
    expect(v.look).toBe("over");
    expect(v.sentence).toBe(`48${NB}€ de plus que le plan en novembre.`);
    expect(v.button).toBeNull();
    expect(v.spoken).toBe(
      `Reste à dépenser en novembre${NB}: moins 48 euros. 48 euros de plus que le plan en novembre.`,
    );
  });

  it("future month: Marge prévue in pencil, the spoken label names no year", () => {
    const jan = buildMonthInput(W, JAN);
    const margin = planSummary(planFor(JAN, jan)).margin;
    expect(margin).toBe(58235);
    const v = hero({
      kind: "future",
      month: JAN,
      range: jan.range,
      plannedMargin: margin,
    });
    expect(v).toMatchObject({
      label: "Marge prévue",
      amount: 58235,
      text: `582,35${NB}€`,
      look: "pencil",
      summary: null,
      sentence: null,
      button: null,
    });
    expect(v.spoken).toBe(
      `Marge prévue pour janvier${NB}: 582 euros 35, prévu.`,
    );
  });

  it("future month: a round margin drops its ,00 (pencil), a negative one keeps its minus", () => {
    expect(
      hero({ kind: "future", month: JAN, plannedMargin: 50000 }).text,
    ).toBe(`500${NB}€`);
    expect(
      hero({ kind: "future", month: JAN, plannedMargin: -2000 }).spoken,
    ).toBe(`Marge prévue pour janvier${NB}: moins 20 euros, prévu.`);
  });
});

// Audit round, lane shared-views, Task SV4 (home.md § States _Negative_,
// § Interactions, § Accessibility; audit M1): a negative hero names its
// biggest contributor, the line most over its plan or hors plan when larger.
describe("heroView's biggest contributor (M1)", () => {
  // The audit round's seed: a 900 € hors plan expense on 10 December.
  const withExpense = {
    ...input,
    transactions: [
      ...input.transactions,
      tx({ date: "2026-12-10", amount: 90000 as Cents }),
    ],
  };
  const f900 = leftToSpend(withExpense, TODAY);
  const lines900 = lineProgress(withExpense, TODAY);
  const lineNames = W.lines.map((l) => ({ id: l.id, name: l.name }));
  const amount = (cents: number) => ({ amount: cents as Cents });

  // Home's real _Hors plan_ summary for décembre, as both apps pass it.
  const unplanned900 = {
    amount: closePreview(withExpense, []).unplanned as Cents,
  };

  // home.md § States _Negative_, 09-content and the plan's seed figures give
  // _…dont 900,00 € hors plan._, but the spec's own rule (hors plan's total
  // when larger) gives 942,50 € on the seed: décembre already holds 42,50 €
  // of hors plan in 3 expenses. The test pins what the real summary gives;
  // the example is the orchestrator's to settle (lane report, change request).
  it("the 900 € hors plan world names hors plan's whole month: _…dont 942,50 € hors plan._", () => {
    expect(f900.leftToSpend).toBe(-11435);
    expect(unplanned900.amount).toBe(4250 + 90000);
    // No line is over its plan by as much.
    expect(Math.max(...lines900.map((l) => l.over))).toBeLessThan(
      unplanned900.amount,
    );
    const v = hero(
      { lines: lines900, unplanned: unplanned900, lineNames },
      f900,
    );
    expect(v.sentence).toBe(
      `114,35${NB}€ de plus que le plan ce mois-ci, dont 942,50${NB}€ hors plan.`,
    );
    expect(v.contributor).toEqual({
      target: "unplanned",
      lead: `114,35${NB}€ de plus que le plan ce mois-ci, `,
      text: `dont 942,50${NB}€ hors plan`,
      spoken: "dont 942 euros 50 hors plan",
    });
    expect(v.spoken).toBe(
      `Reste à dépenser${NB}: moins 114 euros 35. 114 euros 35 de plus que le plan ce mois-ci, dont 942 euros 50 hors plan.`,
    );
    expect(v.button).toBe("move");
  });

  it("a real amount keeps its cents: hors plan at exactly 900 € reads _dont 900,00 € hors plan_", () => {
    const v = hero(
      { lines: lines900, unplanned: amount(90000), lineNames },
      f900,
    );
    expect(v.contributor?.text).toBe(`dont 900,00${NB}€ hors plan`);
    expect(v.contributor?.spoken).toBe("dont 900 euros hors plan");
  });

  it("names nothing until the caller gives the lines' names (the apps opt in in wave B)", () => {
    const v = hero({ lines: lines900, unplanned: amount(90000) }, f900);
    expect(v.contributor).toBeNull();
    expect(v.sentence).toBe(`114,35${NB}€ de plus que le plan ce mois-ci.`);
  });

  const sorties = { lineId: L.sorties, over: 2000 as Cents };
  const courses = (over: number) => ({
    lineId: L.courses,
    over: over as Cents,
  });
  const negative = { leftToSpend: -4800, perDay: 0, leftThisWeek: 0 };

  it("a line over by more than hors plan: that line", () => {
    const v = hero(
      { lines: [courses(500), sorties], unplanned: amount(1500), lineNames },
      negative,
    );
    expect(v.sentence).toBe(
      `48${NB}€ de plus que le plan ce mois-ci, dont 20${NB}€ de plus que prévu sur Sorties.`,
    );
    expect(v.contributor).toMatchObject({
      target: L.sorties,
      spoken: "dont 20 euros de plus que prévu sur Sorties",
    });
  });

  it("a tie goes to the line: hors plan only when larger", () => {
    const v = hero(
      { lines: [sorties], unplanned: amount(2000), lineNames },
      negative,
    );
    expect(v.contributor?.target).toBe(L.sorties);
  });

  it("of two lines over by as much, the first in plan order", () => {
    const v = hero({ lines: [courses(2000), sorties], lineNames }, negative);
    expect(v.contributor?.target).toBe(L.courses);
  });

  it("nothing over and no hors plan: no contributor, the sentence as before", () => {
    const v = hero({ lines: [], unplanned: amount(0), lineNames }, negative);
    expect(v.contributor).toBeNull();
    expect(v.sentence).toBe(`48${NB}€ de plus que le plan ce mois-ci.`);
  });

  it("only the current month's negative hero: positive, future, past open and closed say nothing", () => {
    const extra = { lines: [sorties], unplanned: amount(90000), lineNames };
    expect(hero(extra).contributor).toBeNull();
    expect(
      hero({ ...extra, kind: "future", month: JAN, plannedMargin: -2000 })
        .contributor,
    ).toBeNull();
    const past = hero({ ...extra, kind: "pastOpen", month: NOV }, negative);
    expect(past.contributor).toBeNull();
    expect(past.sentence).toBe(`48${NB}€ de plus que le plan en novembre.`);
    expect(
      hero({ ...extra, kind: "closed", month: NOV, close: novClose })
        .contributor,
    ).toBeNull();
  });
});

describe("breakdownRows (D’où vient ce chiffre)", () => {
  it("lists the five rows with their signs, and the two division lines", () => {
    const b = breakdownRows(figures, DEC, { kind: "current" });
    expect(b.title).toBe("D’où vient ce chiffre");
    expect(b.rows.map((r) => [r.label, r.text])).toEqual([
      ["Revenus attendus", `2${NN}580${NB}€`],
      ["Reporté de novembre", `+18${NB}€`],
      ["Dépenses à date fixe et épargne", `${MINUS}1${NN}517,65${NB}€`],
      ["Déjà dépensé", `${MINUS}294,70${NB}€`],
      ["Reste à dépenser", `785,65${NB}€`],
    ]);
    expect(b.rows.map((r) => r.target)).toEqual([
      "plan",
      "close",
      "plan",
      "activity",
      null,
    ]);
    expect(b.rows[2]?.spoken).toBe(
      "Dépenses à date fixe et épargne, moins 1517 euros 65.",
    );
    expect(b.perDay).toBe(`785,65${NB}€ pour 26 jours`);
    expect(b.week).toBe("4 jours restants cette semaine");
  });

  it("shows Dont avant Pocket only when it isn't 0", () => {
    const first = breakdownRows({ ...figures, beforePocketSpent: 27670 }, DEC, {
      kind: "current",
    });
    expect(first.rows.map((r) => r.label)).toContain("Dont avant Pocket");
    const row = first.rows.find((r) => r.key === "beforePocket");
    expect(row?.text).toBe(`${MINUS}276,70${NB}€`);
    expect(first.rows.findIndex((r) => r.key === "beforePocket")).toBe(
      first.rows.findIndex((r) => r.key === "spent") + 1,
    );
    expect(
      breakdownRows(figures, DEC, { kind: "current" }).rows.some(
        (r) => r.key === "beforePocket",
      ),
    ).toBe(false);
  });

  it("drops the carried row when nothing was carried, and elides de before a vowel", () => {
    const none = breakdownRows({ ...figures, carriedIn: 0 }, DEC, {
      kind: "current",
    });
    expect(none.rows.some((r) => r.key === "carried")).toBe(false);
    const nov = breakdownRows(figures, NOV, { kind: "pastOpen" });
    expect(nov.rows.find((r) => r.key === "carried")?.month).toBe("2026-10");
    expect(nov.rows[1]?.label).toBe("Reporté d’octobre");
  });

  it("has no division lines away from the current month or below zero", () => {
    expect(breakdownRows(figures, NOV, { kind: "pastOpen" }).perDay).toBeNull();
    const neg = breakdownRows({ ...figures, leftToSpend: -4800 }, DEC, {
      kind: "current",
    });
    expect(neg.perDay).toBeNull();
    expect(neg.week).toBeNull();
    expect(neg.rows.at(-1)?.text).toBe(`${MINUS}48${NB}€`);
  });

  it("hides the week line on the last day of the week, says 1 jour", () => {
    const last = breakdownRows(leftToSpend(input, d("2027-01-04")), DEC, {
      kind: "current",
    });
    expect(last.perDay).toBe(`785,65${NB}€ pour 1 jour`);
    expect(last.week).toBeNull();
  });
});

describe("lineProgressView (Line row, Line progress)", () => {
  const ctx = { kind: "current" as const, month: DEC, home: true };

  it("weekly line: the week leads, the month underneath", () => {
    const v = lineProgressView(progressOf(L.courses), line(L.courses), ctx);
    expect(v).toMatchObject({
      name: "Courses",
      remaining: { text: `13${NB}€ restants`, tone: "calm" },
      trailing: { text: `22,00${NB}€`, kind: "real" },
      plan: `sur 35${NB}€`,
      rollover: false,
      weekLabel: "Cette semaine",
      monthLine: {
        spent: `64,30${NB}€`,
        planned: `155${NB}€`,
        text: `64,30${NB}€ sur 155${NB}€ ce mois-ci`,
      },
      carriedNote: null,
      sentence: null,
      move: null,
      bar: { spent: 2200, planned: 3500, carried: 0 },
    });
    expect(v.spoken).toBe(
      "Courses, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus.",
    );
  });

  it("over its plan: the sentence, the move with the overspend", () => {
    const v = lineProgressView(progressOf(L.sorties), line(L.sorties), ctx);
    expect(v).toMatchObject({
      trailing: { text: `80,00${NB}€`, kind: "real" },
      plan: `sur 60${NB}€`,
      weekLabel: null,
      monthLine: null,
      remaining: { text: `20${NB}€ de dépassement`, tone: "over" },
      sentence: null,
      overTag: null,
      move: 2000,
      bar: { spent: 8000, planned: 6000, carried: 0 },
    });
    expect(v.spoken).toBe(
      "Sorties, 80 euros dépensés sur 60 prévus, 20 euros de plus que prévu.",
    );
  });

  it("under plan: no sentence, the room spoken", () => {
    const v = lineProgressView(progressOf(L.carburant), line(L.carburant), ctx);
    expect(v.sentence).toBeNull();
    expect(v.overTag).toBeNull();
    expect(v.move).toBeNull();
    expect(v.spoken).toBe(
      "Carburant, 50 euros dépensés sur 80 prévus, reste 30 euros.",
    );
  });

  it("nothing spent: Rien dépensé in place of the amount", () => {
    const v = lineProgressView(progressOf(L.coiffeur), line(L.coiffeur), ctx);
    expect(v.trailing).toEqual({ text: "Rien dépensé", kind: "words" });
    expect(v.plan).toBe(`sur 25${NB}€`);
    expect(v.spoken).toBe("Coiffeur, rien dépensé sur 25 euros prévus.");
  });

  it("rollover: the carry in the plan, its note and its spoken part", () => {
    const v = lineProgressView(progressOf(L.cadeaux), line(L.cadeaux), ctx);
    expect(v).toMatchObject({
      plan: `sur 150${NB}€`,
      rollover: true,
      carriedNote: `dont 30${NB}€ reportés de novembre`,
      bar: { spent: 4500, planned: 15000, carried: 3000 },
    });
    expect(v.spoken).toBe(
      "Cadeaux, 45 euros dépensés sur 150 prévus, dont 30 reportés de novembre, reste 105 euros.",
    );
  });

  it("rollover with nothing spent still says the carry", () => {
    const p: LineProgress = { ...progressOf(L.cadeaux), spent: 0 };
    expect(lineProgressView(p, line(L.cadeaux), ctx).spoken).toBe(
      "Cadeaux, rien dépensé sur 150 euros prévus, dont 30 reportés de novembre.",
    );
  });

  it("a negative carry: no marker, the note says it", () => {
    const p: LineProgress = {
      ...progressOf(L.cadeaux),
      planned: 9000,
      carried: -3000,
    };
    const v = lineProgressView(p, line(L.cadeaux), ctx);
    expect(v.rollover).toBe(false);
    expect(v.carriedNote).toBe(`30${NB}€ en moins, reportés de novembre`);
  });

  it("exactly on plan: Tout est dépensé", () => {
    const p: LineProgress = { ...progressOf(L.sorties), spent: 6000, over: 0 };
    const v = lineProgressView(p, line(L.sorties), ctx);
    expect(v.remaining).toEqual({ text: "Tout est dépensé", tone: "calm" });
    expect(v.overTag).toBeNull();
    expect(v.move).toBeNull();
    expect(v.spoken).toBe(
      "Sorties, 60 euros dépensés sur 60 prévus, tout est dépensé.",
    );
  });

  it("weekly line over its week: the week's sentence and its overspend to move", () => {
    const base = progressOf(L.courses);
    const p: LineProgress = {
      ...base,
      spent: 8530,
      week: base.week && { ...base.week, spent: 4300, over: 800 },
    };
    const v = lineProgressView(p, line(L.courses), ctx);
    expect(v.remaining).toEqual({
      text: `8${NB}€ de dépassement`,
      tone: "over",
    });
    expect(v.overTag).toBeNull();
    expect(v.plan).toBe(`sur 35${NB}€`);
    expect(v.move).toBe(800);
    expect(v.spoken).toBe(
      "Courses, cette semaine 43 euros dépensés sur 35 prévus, 8 euros de plus cette semaine. Ce mois-ci 85 euros 30 sur 155 prévus.",
    );
  });

  it("zero plan: Rien de prévu ce mois-ci, or all of it over", () => {
    const p: LineProgress = {
      ...progressOf(L.coiffeur),
      planned: 0,
    };
    const empty = lineProgressView(p, line(L.coiffeur), ctx);
    expect(empty.remaining).toEqual({
      text: "Rien de prévu ce mois-ci",
      tone: "calm",
    });
    expect(empty.spoken).toBe("Coiffeur, rien de prévu ce mois-ci.");
    expect(empty.overTag).toBeNull();
    const spent = lineProgressView(
      { ...p, spent: 3800, over: 3800 },
      line(L.coiffeur),
      ctx,
    );
    expect(spent.remaining?.text).toBe(`38${NB}€ de dépassement`);
    expect(spent.overTag).toBeNull();
    expect(spent.plan).toBe(`sur 0${NB}€`);
    expect(spent.move).toBe(3800);
  });

  it("leaves Activity and Check-in progress unchanged", () => {
    const v = lineProgressView(progressOf(L.sorties), line(L.sorties), {
      kind: "current",
      month: DEC,
    });
    expect(v.remaining).toBeUndefined();
    expect(v.sentence?.text).toBe(`20${NB}€ de plus que prévu`);
    expect(v.overTag).toBe(`+20${NB}€`);
  });
  it("points out the lower monthly remainder on a weekly line", () => {
    const base = progressOf(L.courses);
    const v = lineProgressView(
      { ...base, spent: base.planned - 500 },
      line(L.courses),
      ctx,
    );
    expect(v.sentence?.text).toBe(`Il reste 5${NB}€ pour le mois`);
    expect(v.spoken).toContain("Il reste 5 euros pour le mois");
  });
  it("identifies a zero allowance for just the week", () => {
    const base = progressOf(L.courses);
    const v = lineProgressView(
      {
        ...base,
        week: base.week && { ...base.week, planned: 0, spent: 0, over: 0 },
      },
      line(L.courses),
      ctx,
    );
    expect(v.remaining?.text).toBe("Rien de prévu cette semaine");
    expect(v.monthLine?.text).toContain("155");
  });
  it("keeps the monthly overage when the week is exactly spent", () => {
    const base = progressOf(L.courses);
    const v = lineProgressView(
      {
        ...base,
        spent: base.planned + 300,
        week: base.week && { ...base.week, spent: base.week.planned, over: 0 },
      },
      line(L.courses),
      ctx,
    );
    expect(v.sentence?.text).toBe(`Budget du mois dépassé de 3${NB}€`);
    expect(v.spoken.match(/Budget du mois dépassé de 3 euros/g)).toHaveLength(
      1,
    );
    expect(v.move).toBe(300);
  });
  it("flags a spent monthly allowance even if there is weekly room", () => {
    const base = progressOf(L.courses);
    const v = lineProgressView(
      { ...base, spent: base.planned },
      line(L.courses),
      ctx,
    );
    expect(v.remaining?.text).toBe(`13${NB}€ restants`);
    expect(v.sentence?.text).toBe("Budget du mois épuisé");
    expect(v.spoken).toContain("Budget du mois épuisé");
    const over = lineProgressView(
      { ...base, spent: base.planned + 300 },
      line(L.courses),
      ctx,
    );
    expect(over.sentence?.text).toBe(`Budget du mois dépassé de 3${NB}€`);
    expect(over.move).toBe(300);
  });
  it("closed month: final values, no move", () => {
    const v = lineProgressView(progressOf(L.sorties), line(L.sorties), {
      kind: "closed",
      month: DEC,
    });
    expect(v.sentence?.text).toBe(`20${NB}€ de plus que prévu`);
    expect(v.move).toBeNull();
  });

  it.each(["closed", "pastOpen"] as const)(
    "weekly line in a past month (%s): the month's final real vs planned, no week",
    (kind) => {
      // The engine clamps novembre's week to its last one (30 novembre →
      // 6 décembre), which holds décembre's spending: not _this week_.
      const nov = buildMonthInput(W, NOV);
      const courses = lineProgress(nov, TODAY).find(
        (p) => p.lineId === L.courses,
      );
      if (!courses) throw new Error("no Courses in novembre");
      expect(courses).toMatchObject({
        planned: 15000,
        spent: 0,
        week: { start: "2026-11-30", planned: 3500, spent: 4230, over: 730 },
      });
      const v = lineProgressView(courses, line(L.courses), {
        kind,
        month: NOV,
      });
      expect(v).toMatchObject({
        trailing: { text: "Rien dépensé", kind: "words" },
        plan: `sur 150${NB}€`,
        weekLabel: null,
        monthLine: null,
        sentence: null,
        bar: { spent: 0, planned: 15000, carried: 0 },
        move: null,
      });
      expect(v.spoken).toBe("Courses, rien dépensé sur 150 euros prévus.");

      const spent = lineProgressView(
        { ...courses, spent: 16000, over: 1000 },
        line(L.courses),
        { kind, month: NOV },
      );
      expect(spent).toMatchObject({
        trailing: { text: `160,00${NB}€`, kind: "real" },
        plan: `sur 150${NB}€`,
        weekLabel: null,
        sentence: { text: `10${NB}€ de plus que prévu`, tone: "over" },
        bar: { spent: 16000, planned: 15000, carried: 0 },
        move: kind === "closed" ? null : 1000,
      });
      expect(spent.spoken).toBe(
        "Courses, 160 euros dépensés sur 150 prévus, 10 euros de plus que prévu.",
      );
    },
  );

  it("future month: the planned amount only, no bar", () => {
    const jan = buildMonthInput(W, JAN);
    const courses = lineProgress(jan, TODAY).find(
      (p) => p.lineId === L.courses,
    );
    if (!courses) throw new Error("no Courses in janvier");
    const v = lineProgressView(courses, line(L.courses), {
      kind: "future",
      month: JAN,
    });
    expect(v).toMatchObject({
      trailing: { text: `155${NB}€ prévus`, kind: "planned" },
      plan: null,
      weekLabel: null,
      monthLine: null,
      sentence: null,
      bar: null,
      move: null,
    });
    expect(v.spoken).toBe("Courses, 155 euros prévus.");
  });
});

describe("a line in another month than the one shown (owner round 3, design §4)", () => {
  const own = (shown?: MonthKey, over: Partial<LineProgress> = {}) =>
    lineProgressView(
      { ...progressOf(L.courses), month: JAN, ...over },
      line(L.courses),
      { kind: "current", month: JAN, shown },
    );

  it("the meta and the sentence say janvier", () => {
    const v = own(DEC);
    expect(v.monthLabel).toBe("janvier");
    expect(lineRowMeta(v)).toBe("Cette semaine · janvier");
    expect(lineRowMeta(v, { week: false })).toBe("Janvier");
    expect(v.spoken).toBe(
      "Courses, janvier, cette semaine 22 euros dépensés sur 35 prévus, reste 13 euros. Ce mois-ci 64 euros 30 sur 155 prévus.",
    );
    const monthly = own(DEC, { week: null });
    expect(lineRowMeta(monthly)).toBe("Janvier");
    expect(monthly.spoken).toMatch(/^Courses, janvier, 64 euros 30 dépensés/);
    const none = own(DEC, { week: null, spent: 0, planned: 0, carried: 0 });
    expect(none.spoken).toBe("Courses, janvier, rien de prévu ce mois-ci.");
  });

  it("the month shown, or none given: word for word as before", () => {
    const before = own();
    expect(own(JAN)).toEqual(before);
    expect(before.monthLabel).toBeNull();
    expect(lineRowMeta(before)).toBe("Cette semaine");
    expect(lineRowMeta(before, { week: false })).toBeNull();
    expect(before.spoken).toMatch(/^Courses, cette semaine/);
  });

  it("a due item ends with its month, and is spoken with it", () => {
    const third = d("2027-01-03");
    const item = {
      ...dueOf(L.electricite),
      month: JAN,
      dueDate: d("2027-01-02"),
    };
    const v = upcomingView(item, line(L.electricite), third, DEC);
    expect(v.meta).toBe("Prévu le 2, à valider · janvier");
    expect(v.metaStart).toBe("Prévu le 2, à valider");
    expect(v.spoken).toBe(
      "Électricité, janvier, 68 euros prévus, prévu le 2 janvier, à valider.",
    );
    const today = { ...item, dueDate: third };
    expect(upcomingView(today, line(L.electricite), third, DEC).metaEnd).toBe(
      ", aujourd’hui · janvier",
    );
    expect(upcomingView(item, line(L.electricite), third, JAN)).toEqual(
      upcomingView(item, line(L.electricite), third),
    );
  });
});

describe("upcomingView (Upcoming row)", () => {
  it("à valider, due today: Valider, the schedule icon after À valider", () => {
    const v = upcomingView(dueOf(L.electricite), line(L.electricite), TODAY);
    expect(v).toMatchObject({
      name: "Électricité",
      amount: `68${NB}€`,
      metaStart: "À valider",
      metaEnd: ", aujourd’hui",
      icon: "schedule",
      ring: "dashed",
      validate: true,
      validateLabel: "Valider",
      validateSpoken: "Valider Électricité",
    });
    expect(v.meta).toBe("À valider, aujourd’hui");
    expect(v.spoken).toBe(
      "Électricité, 68 euros prévus, à valider aujourd’hui.",
    );
  });

  it("automatic, two days ahead: Le 12, automatique, then the bolt", () => {
    const v = upcomingView(dueOf(L.telephone), line(L.telephone), TODAY);
    expect(v).toMatchObject({
      amount: `15,99${NB}€`,
      meta: "Le 12, automatique",
      metaStart: "Le 12, automatique",
      metaEnd: "",
      icon: "bolt",
      ring: "plain",
      validate: false,
    });
    expect(v.spoken).toBe(
      "Téléphone, 15 euros 99 prévus, le 12 décembre, automatique.",
    );
  });

  it("tomorrow is Demain", () => {
    const v = upcomingView(
      dueOf(L.telephone),
      line(L.telephone),
      d("2026-12-11"),
    );
    expect(v.meta).toBe("Demain, automatique");
    expect(v.spoken).toBe(
      "Téléphone, 15 euros 99 prévus, demain, automatique.",
    );
    const prov = upcomingView(
      dueOf(L.provision),
      line(L.provision),
      d("2026-12-27"),
    );
    expect(prov.meta).toBe("Demain, à valider");
  });

  it("à valider, not yet due: Le 28, à valider, with Valider and no icon", () => {
    const v = upcomingView(dueOf(L.provision), line(L.provision), TODAY);
    expect(v).toMatchObject({
      meta: "Le 28, à valider",
      icon: null,
      ring: "dashed",
      validate: true,
      validateSpoken: "Valider Provision assurance auto",
    });
    expect(v.spoken).toBe(
      "Provision assurance auto, 29 euros 17 prévus, le 28 décembre, à valider.",
    );
  });

  it("due date passed: Prévu le 10, à valider, with no icon", () => {
    const v = upcomingView(
      dueOf(L.electricite),
      line(L.electricite),
      d("2026-12-11"),
    );
    expect(v.meta).toBe("Prévu le 10, à valider");
    // A passed date isn't late in Pocket's voice: no `schedule` (pocket-components § Upcoming row).
    expect(v.icon).toBeNull();
    expect(v.validate).toBe(true);
    expect(v.spoken).toBe(
      "Électricité, 68 euros prévus, prévu le 10 décembre, à valider.",
    );
  });

  it("day 1 is le 1er; a date in the next calendar month keeps its day", () => {
    const item = { ...dueOf(L.provision), dueDate: d("2027-01-01") };
    const v = upcomingView(item, line(L.provision), TODAY);
    expect(v.meta).toBe("Le 1er, à valider");
    expect(v.spoken).toContain("le 1er janvier");
  });

  it("an automatic line due today and not synced yet stays automatic", () => {
    const item = {
      ...dueOf(L.telephone),
      dueDate: TODAY,
      status: "due" as const,
    };
    const v = upcomingView(item, line(L.telephone), TODAY);
    expect(v.meta).toBe("Aujourd’hui, automatique");
    expect(v.validate).toBe(false);
  });
});

describe("unplannedView", () => {
  it("Hors plan, the total and the count", () => {
    expect(unplannedView({ amount: 4250, count: 3 })).toEqual({
      label: "Hors plan",
      amount: `42,50${NB}€`,
      meta: "3 dépenses",
      spoken: "Hors plan, 42 euros 50, 3 dépenses.",
      visible: true,
    });
    expect(unplannedView({ amount: 740, count: 1 }).meta).toBe("1 dépense");
    expect(unplannedView({ amount: 0, count: 0 }).visible).toBe(false);
  });
});

describe("bannerFor (home.md § Banners)", () => {
  const none = {
    syncFailed: 0,
    monthToClose: null,
    checkIn: null,
    pendingTransfers: [],
  };
  // Phase 4: the transfers as stored, with pot names (the pending-transfer
  // cases themselves are in accounts.test.ts).
  const voyage = W.pendingTransfers.filter((p) => p.doneAt === null);

  it("pending transfers: one pot payment names its pot and is settled on the banner", () => {
    const [one] = voyage;
    expect(bannerFor({ ...none, pendingTransfers: voyage, pots })).toEqual({
      kind: "pendingTransfers",
      icon: "pending",
      headline: `180${NB}€ à reprendre de la poche Voyage`,
      supporting: null,
      action: "Voir",
      actionLabel: "Voir",
      pending: {
        one,
        total: null,
        spoken: `180${NB}€ à reprendre de la poche Voyage`,
      },
    });
  });

  // Owner round 2, item 9 (home.md § The pending-transfers banner).
  const [repay] = voyage;
  if (!repay) throw new Error("no pot payment in the example world");
  const leftover = {
    ...repay,
    id: "pt-leftover" as Id,
    kind: "leftoverToPot" as const,
    fromAccountId: repay.toAccountId,
    fromPotId: null,
    toAccountId: repay.fromAccountId,
    toPotId: repay.fromPotId,
    amount: 12640,
    sourceTransactionId: null,
  };
  const cover = {
    ...repay,
    id: "pt-cover" as Id,
    kind: "coverFromPot" as const,
    amount: 5000,
    sourceTransactionId: null,
  };

  it("one leftover sent to a pot: _126,40 € à mettre dans la poche Voyage_", () => {
    const banner = bannerFor({ ...none, pendingTransfers: [leftover], pots });
    expect(banner?.headline).toBe(`126,40${NB}€ à mettre dans la poche Voyage`);
    expect(banner?.pending?.one).toBe(leftover);
  });

  it("one pot covering a month takes money back from it", () => {
    const banner = bannerFor({ ...none, pendingTransfers: [cover], pots });
    expect(banner?.headline).toBe(`50${NB}€ à reprendre de la poche Voyage`);
    expect(banner?.pending?.one).toBe(cover);
  });

  it("two or more: counted, with their total in pencil, and Voir", () => {
    expect(
      bannerFor({ ...none, pendingTransfers: [repay, leftover], pots }),
    ).toEqual({
      kind: "pendingTransfers",
      icon: "pending",
      headline: "2 virements à faire",
      supporting: null,
      action: "Voir",
      actionLabel: "Voir",
      pending: {
        one: null,
        total: { cents: 30640, text: `306,40${NB}€` },
        spoken: "2 virements à faire, 306 euros 40 prévus",
      },
    });
  });

  it("done or deleted transfers don't count", () => {
    const done = { ...leftover, doneAt: "2026-12-07T18:00:00.000Z" };
    const deleted = { ...cover, deletedAt: "2026-12-07T18:00:00.000Z" };
    expect(
      bannerFor({ ...none, pendingTransfers: [repay, done, deleted], pots })
        ?.pending?.one,
    ).toBe(repay);
  });

  it("follows the priority: sync, month to close, check-in, transfers", () => {
    const all = {
      syncFailed: 3,
      monthToClose: NOV,
      checkIn: { spent: 18900 },
      pendingTransfers: voyage,
      pots,
    };
    expect(bannerFor(all)).toEqual({
      kind: "syncFailed",
      icon: "sync_problem",
      headline: "3 opérations n’ont pas pu être envoyées.",
      supporting: null,
      action: "Réessayer",
      actionLabel: "Réessayer",
    });
    expect(bannerFor({ ...all, syncFailed: 0 })).toEqual({
      kind: "monthToClose",
      icon: "event_available",
      headline: "Novembre est terminé",
      supporting: "Clôture-le en 10 secondes.",
      action: "Clôturer",
      actionLabel: "Clôturer novembre",
    });
    expect(bannerFor({ ...all, syncFailed: 0, monthToClose: null })).toEqual({
      kind: "checkIn",
      icon: "checklist",
      headline: "Le point de la semaine",
      supporting: `189${NB}€ dépensés cette semaine.`,
      action: "Faire le point",
      actionLabel: "Faire le point",
    });
    expect(bannerFor(none)).toBeNull();
  });

  it("one failed operation is singular", () => {
    expect(bannerFor({ ...none, syncFailed: 1 })?.headline).toBe(
      "1 opération n’a pas pu être envoyée.",
    );
  });
});

describe("snackbars", () => {
  it("validated, skipped, moved", () => {
    expect(dueValidatedMessage("Électricité", 7120)).toBe(
      `Électricité validée${NB}: 71,20${NB}€`,
    );
    expect(dueValidatedMessage("Électricité", 6800)).toBe(
      `Électricité validée${NB}: 68,00${NB}€`,
    );
    expect(dueSkippedMessage("Électricité")).toBe(
      `Électricité${NB}: pas ce mois-ci`,
    );
    expect(movedMessage(2000, "Cadeaux", "Sorties")).toBe(
      `20${NB}€ pris sur Cadeaux pour Sorties`,
    );
    expect(movedMessage(2917, "Provision assurance auto", null)).toBe(
      `29,17${NB}€ pris sur Provision assurance auto`,
    );
  });
});

describe("moveSheetView (Move money sheet)", () => {
  const names = W.lines.map((l) => ({
    id: l.id,
    name: l.name,
    provision: l.id === L.provision,
  }));
  const fromSorties = moveSources(input, TODAY, {
    lineId: L.sorties,
    amount: 2000,
  });

  it("from an over line: Rattraper 20 €, both sections, the most room preselected", () => {
    const v = moveSheetView({
      kind: "current",
      month: DEC,
      target: { name: "Sorties" },
      over: 2000,
      sources: fromSorties,
      lines: names,
      selected: null,
      amount: 2000,
    });
    expect(v.title).toBe(`Rattraper 20${NB}€`);
    expect(v.subtitle).toBe(`Sur quelle ligne les prendre${NN}?`);
    expect(v.spending?.title).toBe("Dépenses au fil du mois");
    expect(v.spending?.rows.map((r) => [r.name, r.text, r.take])).toEqual([
      ["Cadeaux", `105${NB}€ disponibles`, 2000],
      ["Courses", `90,70${NB}€ disponibles`, 2000],
      ["Carburant", `30${NB}€ disponibles`, 2000],
      ["Animaux", `27,10${NB}€ disponibles`, 2000],
      ["Coiffeur", `25${NB}€ disponibles`, 2000],
    ]);
    expect(v.spending?.rows[0]?.spoken).toBe(
      "Prendre 20 euros sur Cadeaux, 105 euros disponibles",
    );
    expect(v.savings).toEqual({
      title: "Épargne pas encore versée",
      rows: [
        {
          lineId: L.provision,
          name: "Provision assurance auto",
          room: 2917,
          take: 2000,
          text: `29,17${NB}€ prévus`,
          spoken:
            "Prendre 20 euros sur Provision assurance auto, 29 euros 17 prévus",
        },
      ],
    });
    // Covering an overspend changes the figure: no sentence says it doesn't.
    expect(JSON.stringify(v)).not.toMatch(/change pas|Augmente/i);
    expect(v).toMatchObject({
      selected: L.cadeaux,
      note: null,
      amount: 2000,
      capped: false,
      helper: null,
      button: `Prendre 20${NB}€ sur Cadeaux`,
    });
  });

  it("caps the amount at the chosen source's room and says so", () => {
    const v = moveSheetView({
      kind: "current",
      month: DEC,
      target: { name: "Sorties" },
      over: 2000,
      sources: fromSorties,
      lines: names,
      selected: L.coiffeur,
      amount: 3000,
    });
    expect(v.amount).toBe(2500);
    expect(v.capped).toBe(true);
    expect(v.helper).toBe(`25${NB}€ au maximum sur Coiffeur`);
    expect(v.button).toBe(`Prendre 25${NB}€ sur Coiffeur`);
  });

  it("from a short month: Trouver 52,15 €, the same sources, each taking what it can", () => {
    const short = {
      kind: "current" as const,
      month: DEC,
      target: null,
      over: 5215,
      sources: moveSources(input, TODAY, { lineId: null, amount: 5215 }),
      lines: names,
      selected: null,
      amount: 5215,
    };
    const v = moveSheetView(short);
    expect(v.title).toBe(`Trouver 52,15${NB}€`);
    expect(v.spending?.rows.map((r) => [r.name, r.take])).toEqual([
      ["Cadeaux", 5215],
      ["Courses", 5215],
      ["Carburant", 3000],
      ["Animaux", 2710],
      ["Coiffeur", 2500],
    ]);
    expect(v.spending?.rows[2]?.spoken).toBe(
      "Prendre 30 euros sur Carburant, 30 euros disponibles",
    );
    expect(v.button).toBe(`Prendre 52,15${NB}€ sur Cadeaux`);
    // A provision is named by its short form past 40 characters.
    const saved = moveSheetView({ ...short, selected: L.provision });
    expect(saved.helper).toBe(
      `29,17${NB}€ au maximum sur Provision assurance auto`,
    );
    expect(saved.button).toBe(`Prendre 29,17${NB}€ sur la provision`);
    expect(saved.button?.length).toBeLessThanOrEqual(40);
  });

  it("caps a hero move at the real shortfall even if more was typed", () => {
    const v = moveSheetView({
      kind: "current",
      month: DEC,
      target: null,
      over: 1000,
      sources: moveSources(input, TODAY, { lineId: null, amount: 1000 }),
      lines: names,
      selected: null,
      amount: 2500,
    });
    expect(v.amount).toBe(1000);
    expect(v.capped).toBe(true);
    expect(v.helper).toBe(`10${NB}€ au maximum pour couvrir le dépassement`);
  });
  it("no source at all: the closing sentence; savings alone are still offered", () => {
    const none = {
      kind: "current" as const,
      month: DEC,
      target: null,
      over: 4800,
      sources: { spending: [], savings: [], preselected: null },
      lines: names,
      selected: null,
      amount: 4800,
    };
    const note =
      "Aucune ligne n’a de reste ce mois-ci. Tu choisiras quoi faire à la clôture.";
    expect(moveSheetView(none)).toMatchObject({
      spending: null,
      savings: null,
      note,
      button: null,
    });
    expect(moveSheetView({ ...none, target: { name: "Sorties" } }).note).toBe(
      note,
    );
    const savings = moveSheetView({
      ...none,
      sources: { ...fromSorties, spending: [], preselected: L.provision },
    });
    expect(savings).toMatchObject({ spending: null, note: null });
    expect(savings.savings?.rows).toHaveLength(1);
  });

  it("from a line in Plan, where nothing is missing: Prendre sur une autre ligne, with the month away from this one", () => {
    const plan = {
      kind: "current" as const,
      month: DEC,
      target: { name: "Carburant" },
      over: 0,
      sources: fromSorties,
      lines: names,
      selected: null,
      amount: null,
    };
    const v = moveSheetView(plan);
    expect(v.title).toBe("Prendre sur une autre ligne");
    expect(v.button).toBeNull();
    expect(v.spending?.rows[0]).toMatchObject({
      take: 0,
      spoken: "Cadeaux, 105 euros disponibles",
    });
    // The amount typed is what a source gives.
    expect(
      moveSheetView({ ...plan, amount: 4000 }).spending?.rows.map(
        (r) => r.take,
      ),
    ).toEqual([4000, 4000, 3000, 2710, 2500]);
    expect(moveSheetView({ ...plan, kind: "future", month: JAN }).title).toBe(
      "Prendre sur une autre ligne en janvier",
    );
  });
});

describe("moveButtonLabel", () => {
  it("keeps the name when it fits in 40 characters", () => {
    expect(moveButtonLabel(2000, { name: "Cadeaux" })).toBe(
      `Prendre 20${NB}€ sur Cadeaux`,
    );
    // Not a provision: never shortened, never cut.
    const long = "Abonnement salle de sport du centre-ville";
    expect(moveButtonLabel(2000, { name: long })).toBe(
      `Prendre 20${NB}€ sur ${long}`,
    );
  });
});

describe("HOME_COPY", () => {
  it("holds the section titles and actions in French typography", () => {
    expect(HOME_COPY).toMatchObject({
      sections: {
        lines: "Dépenses au fil du mois",
        upcoming: "À venir ce mois-ci",
        unplanned: "Hors plan",
      },
      perDay: "par jour",
      thisWeek: "cette semaine",
      noLines: "Aucune dépense au fil du mois prévue.",
      addLine: "Ajouter une ligne",
      nothingDue: "Tout est passé ce mois-ci",
      emptyTitle: "Prépare ton premier mois",
      start: "Commencer",
      resume: "Reprendre les premiers pas",
      move: "Prendre sur une autre ligne",
      validate: "Valider",
      skip: "Pas ce mois-ci",
      editLine: "Modifier la ligne",
      undo: "Annuler",
      backToToday: "Revenir à ce mois-ci",
      details: "Voir le détail",
      amountRequired: "Indique un montant",
      onlineOnly: "Disponible en ligne",
    });
  });

  it("holds the Valider and move form labels (09-content)", () => {
    expect(HOME_COPY.realAmount).toBe("Montant réel");
    expect(HOME_COPY.amount).toBe("Montant");
    expect(HOME_COPY.date).toBe("Date");
    expect(HOME_COPY.account).toBe("Compte");
    expect(HOME_COPY.planned(6800)).toBe(`Prévu${NB}: 68${NB}€`);
    expect(HOME_COPY.planned(2917)).toBe(`Prévu${NB}: 29,17${NB}€`);
    expect(HOME_COPY.countsFor("2026-11" as MonthKey)).toBe(
      "Compte pour novembre",
    );
  });
});
