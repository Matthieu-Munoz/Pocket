// The wording Home shows and speaks, once for both apps (lane home-shared,
// phase 3 Task H1). Values from home.md, pocket-components and 09-content on
// the example world (Thursday 10 December 2026), with the engine's real
// figures.
import { describe, expect, it } from "vitest";
import type { LineProgress } from "../api/months";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { MonthClose } from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import {
  dueItems,
  leftToSpend,
  lineProgress,
  moveSources,
} from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  dueSkippedMessage,
  dueValidatedMessage,
  dueWriteError,
  HOME_COPY,
  homeMonthKind,
  lineProgressView,
  lineRowMeta,
  moveButtonLabel,
  movedMessage,
  moveSheetView,
  upcomingView,
} from "./home";

/** U+00A0, before `:` and `€`. */
const NB = " ";
/** U+202F, thousands. */
const NN = " ";
/** U+2212, the real minus. */
const _MINUS = "−";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;
const DEC = m("2026-12");
const NOV = m("2026-11");
const JAN = m("2027-01");
const TODAY = d(W.today);
const L = X.lines;
const input = buildMonthInput(W, DEC);
const _figures = leftToSpend(input, TODAY);
const progress = lineProgress(input, TODAY);
const due = dueItems(input, TODAY);
const _novClose = W.closes.find((c) => c.month === NOV) as MonthClose;
const _pots = W.pots.map((p) => ({ id: p.id, name: p.name }));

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
    expect(v.helper).toBe(`10${NB}€ au maximum sur Cadeaux`);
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
      heroLabel: "Reste à dépenser",
      sections: {
        lines: "Dépenses au fil du mois",
        unplanned: "Hors plan",
      },
      emptyTitle: "Prépare ton premier mois",
      move: "Prendre sur une autre ligne",
      validate: "Valider",
      undo: "Annuler",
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

describe("a restored payment account", () => {
  it.each([
    SCHEMA_MESSAGES.archivedPayer,
    HOME_COPY.choosePayer,
    HOME_COPY.noPayer,
  ])("drops a stale payer refusal on a fresh snapshot (%s)", (message) => {
    const current = dueOf(L.electricite);
    const failure = { current, message };
    expect(dueWriteError(failure, current)).toBe(message);
    expect(dueWriteError(failure, { ...current })).toBeNull();
    const lost = { current, message: "Réponse perdue" };
    expect(dueWriteError(lost, { ...current })).toBe(lost.message);
  });
});
