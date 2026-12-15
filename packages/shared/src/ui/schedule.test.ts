// Ported from apps/web/src/ui/plan/schedule-summary.test.ts and
// apps/mobile/src/ui/plan/schedule.test.ts + labels.test.ts (lineLabel), with
// the two apps' disagreements settled (ds-repass: mobile-screens-02,
// pocket-components-05, web-screens-23, content-copy-16, R27).
import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleIds, exampleWorld as W } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import {
  editorSummary,
  fitMeta,
  fitSegments,
  joinSegments,
  lineMeta,
  maxDrop,
  metaParts,
  OVERRIDE_EXTRA_PLACEHOLDER,
  overrideAmountLabel,
  overrideMonths,
  overrideResult,
  type PlanLineText,
  scheduleSegments,
  scheduleSummary,
  spokenLineLabel,
  usualMeta,
  WEEK_DAY_OPTIONS,
  weeklyMeta,
} from "./schedule";

const m = (s: string) => s as MonthKey;
const X = exampleIds;
const byId = (id: string) => W.lines.find((l) => l.id === id) as Line;
const DEC = m("2026-12");
const at = { month: DEC, current: DEC } as const;
const RULES = W.rules;

/** French typography spaces read as plain spaces, so the expected strings stay legible. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

const row = (line: Line, extra: Partial<PlanLineText> = {}): PlanLineText => ({
  line,
  month: DEC,
  planned: line.amount,
  override: null,
  carried: 0,
  ...extra,
});

describe("scheduleSummary (pocket-components § Schedule summary, examples)", () => {
  it.each([
    [X.lines.loyer, "Tous les mois, prélevé le 5, automatique"],
    [X.lines.electricite, "Tous les mois, prélevé le 10, à valider"],
    [X.lines.salaire, "Tous les mois, reçu le 5, à valider"],
    [X.lines.courses, "Chaque semaine"],
    [X.lines.sorties, "Tous les mois"],
    [
      X.lines.assuranceAuto,
      "Tous les ans, en juillet, prélevé le 30, automatique",
    ],
    [
      X.lines.stockageEnLigne,
      "Tous les ans, en mars, prélevé le 20, automatique",
    ],
    [X.lines.provision, "Tous les mois, versé le 28, à valider"],
    [
      X.lines.pretAuto,
      "Tous les mois, prélevé le 10, automatique, jusqu’à mars 2028",
    ],
    [
      X.lines.ordinateur,
      "Tous les mois, prélevé le 8, automatique, de novembre 2026 à février 2027",
    ],
  ])("%s", (id, expected) => {
    expect(scheduleSummary(byId(id), at)).toBe(expected);
  });

  it("says Impôts, a one-off in another year, and this year without the year", () => {
    const impots: Line = {
      ...byId(X.lines.electricite),
      name: "Impôts",
      frequency: "once",
      anchorMonth: m("2027-09"),
      startMonth: m("2027-09"),
      dueDay: 15,
    };
    expect(scheduleSummary(impots, at)).toBe(
      "Une seule fois, en septembre 2027, prélevé le 15, à valider",
    );
    expect(scheduleSummary({ ...impots, anchorMonth: DEC }, at)).toBe(
      "Une seule fois, en décembre, prélevé le 15, à valider",
    );
  });

  it("lists the months of an every-N line from its anchor, in calendar order", () => {
    const quarterly: Line = {
      ...byId(X.lines.electricite),
      frequency: "every3",
      anchorMonth: m("2027-01"),
      startMonth: m("2026-07"),
    };
    expect(scheduleSummary(quarterly, at)).toBe(
      "Tous les 3 mois, en janvier, avril, juillet et octobre, prélevé le 10, à valider",
    );
    expect(scheduleSummary({ ...quarterly, frequency: "every6" }, at)).toBe(
      "Tous les 6 mois, en janvier et juillet, prélevé le 10, à valider",
    );
    expect(
      scheduleSummary(
        { ...quarterly, frequency: "every2", anchorMonth: m("2026-08") },
        at,
      ),
    ).toBe(
      "Tous les 2 mois, en février, avril, juin, août, octobre et décembre, prélevé le 10, à valider",
    );
    const sorties: Line = {
      ...byId(X.lines.sorties),
      frequency: "every3",
      anchorMonth: m("2027-01"),
    };
    expect(scheduleSummary(sorties, at)).toBe(
      "Tous les 3 mois, en janvier, avril, juillet et octobre",
    );
  });

  it("falls back to the start month when an every-N line has no anchor", () => {
    const yearly: Line = {
      ...byId(X.lines.assuranceAuto),
      anchorMonth: null,
      startMonth: m("2026-08"),
    };
    expect(scheduleSummary(yearly, at)).toBe(
      "Tous les ans, en août, prélevé le 30, automatique",
    );
  });

  it("says le 1er for day 1", () => {
    expect(scheduleSummary({ ...byId(X.lines.loyer), dueDay: 1 }, at)).toBe(
      "Tous les mois, prélevé le 1er, automatique",
    );
  });

  it("names a start still to come in the month shown, with the year when it isn't this year", () => {
    const later: Line = { ...byId(X.lines.sorties), startMonth: m("2027-03") };
    expect(scheduleSummary(later, at)).toBe(
      "Tous les mois, à partir de mars 2027",
    );
    expect(
      scheduleSummary(
        { ...later, startMonth: DEC },
        { month: m("2026-11"), current: m("2026-11") },
      ),
    ).toBe("Tous les mois, à partir de décembre");
    // The month shown decides, not today's: viewing November from December.
    expect(
      scheduleSummary(
        { ...later, startMonth: DEC },
        { month: m("2026-11"), current: DEC },
      ),
    ).toBe("Tous les mois, à partir de décembre");
    expect(
      scheduleSummary(
        { ...byId(X.lines.loyer), dueDay: 1, startMonth: m("2027-04") },
        at,
      ),
    ).toBe("Tous les mois, prélevé le 1er, automatique, à partir d’avril 2027");
  });

  it("names the end's year only when it isn't the current year", () => {
    const pret: Line = { ...byId(X.lines.pretAuto), endMonth: m("2026-12") };
    expect(scheduleSummary(pret, at)).toBe(
      "Tous les mois, prélevé le 10, automatique, jusqu’à décembre",
    );
  });

  it("gives both years in a range that crosses one", () => {
    const voyage: Line = {
      ...byId(X.lines.voyage),
      startMonth: m("2027-01"),
      endMonth: m("2027-06"),
    };
    expect(scheduleSummary(voyage, at)).toBe(
      "Tous les mois, versé le 5, à valider, de janvier 2027 à juin 2027",
    );
    expect(
      scheduleSummary(voyage, { month: m("2027-01"), current: m("2027-01") }),
    ).toBe("Tous les mois, versé le 5, à valider, jusqu’à juin");
  });

  it("always names an instalment purchase's span", () => {
    const ordinateur = byId(X.lines.ordinateur);
    expect(
      scheduleSummary(ordinateur, {
        month: m("2027-01"),
        current: m("2027-01"),
      }),
    ).toBe(
      "Tous les mois, prélevé le 8, automatique, de novembre 2026 à février 2027",
    );
  });
});

describe("schedule bounds elide de before a vowel (_d’avril_, _d’août_, _d’octobre_)", () => {
  it("says à partir d’avril, d’août", () => {
    const later: Line = { ...byId(X.lines.sorties), startMonth: m("2027-04") };
    expect(scheduleSummary(later, at)).toBe(
      "Tous les mois, à partir d’avril 2027",
    );
    expect(
      scheduleSummary(
        { ...later, startMonth: m("2026-08") },
        { month: m("2026-07"), current: m("2026-07") },
      ),
    ).toBe("Tous les mois, à partir d’août");
  });

  it("says d’avril à juillet, d’octobre 2026 à … for an instalment range", () => {
    const ordinateur: Line = {
      ...byId(X.lines.ordinateur),
      startMonth: m("2027-04"),
      endMonth: m("2027-07"),
    };
    const april = { month: m("2027-04"), current: m("2027-04") } as const;
    expect(scheduleSummary(ordinateur, april)).toBe(
      "Tous les mois, prélevé le 8, automatique, d’avril à juillet",
    );
    expect(
      scheduleSummary(
        { ...ordinateur, startMonth: m("2026-10"), endMonth: m("2027-01") },
        at,
      ),
    ).toBe(
      "Tous les mois, prélevé le 8, automatique, d’octobre 2026 à janvier 2027",
    );
  });
});

describe("fitSegments: whole segments drop when the row is too narrow", () => {
  const segments = scheduleSegments(byId(X.lines.pretAuto), at);

  it("drops bounds, then mode, then day; the frequency stays", () => {
    const texts = [0, 1, 2, 3, 4, 9].map((drop) =>
      joinSegments(fitSegments(segments, drop)),
    );
    expect(texts).toEqual([
      "Tous les mois, prélevé le 10, automatique, jusqu’à mars 2028",
      "Tous les mois, prélevé le 10, automatique",
      "Tous les mois, prélevé le 10",
      "Tous les mois",
      "Tous les mois",
      "Tous les mois",
    ]);
  });

  it("drops the months last", () => {
    const yearly = scheduleSegments(byId(X.lines.assuranceAuto), at);
    expect(joinSegments(fitSegments(yearly, 2))).toBe(
      "Tous les ans, en juillet",
    );
    expect(joinSegments(fitSegments(yearly, 3))).toBe("Tous les ans");
  });
});

describe("editorSummary (plan.md § Fields by kind)", () => {
  const editor = {
    month: DEC,
    current: DEC,
    rules: RULES,
    accounts: W.accounts,
  };

  it("weekly shows the month conversion for the Plan month", () => {
    expect(plain(editorSummary(byId(X.lines.courses), editor))).toBe(
      "35 € chaque semaine, soit 155 € en décembre",
    );
  });

  it("monthly restates amount, day and mode; a past start is left out (Q13)", () => {
    expect(plain(editorSummary(byId(X.lines.loyer), editor))).toBe(
      "780 € tous les mois, prélevé le 5, automatique",
    );
  });

  it("a start month still to come is named", () => {
    expect(
      plain(
        editorSummary(
          { ...byId(X.lines.loyer), startMonth: m("2027-02") },
          editor,
        ),
      ),
    ).toBe(
      "780 € tous les mois, prélevé le 5, automatique, à partir de février 2027",
    );
  });

  it("a set-aside bill says it is paid by the provision", () => {
    expect(plain(editorSummary(byId(X.lines.assuranceAuto), editor))).toBe(
      "350 € tous les ans en juillet, payé par la provision",
    );
  });

  it("income", () => {
    expect(plain(editorSummary(byId(X.lines.salaire), editor))).toBe(
      "2 400 € tous les mois, reçu le 5, à valider",
    );
  });

  it("a draft dated line without its day still says its mode", () => {
    expect(
      plain(editorSummary({ ...byId(X.lines.loyer), dueDay: null }, editor)),
    ).toBe("780 € tous les mois, automatique");
  });
});

describe("weeklyMeta, usualMeta (plan.md § Copy)", () => {
  it("says the weekly amount and the usual amount", () => {
    expect(weeklyMeta(3500, null)).toBe("35 € par semaine");
    expect(usualMeta(78000)).toBe("780 € d’habitude");
  });
});

// Owner round, Task S2: Courses at 35 € on Wednesdays, budget month décembre
// 2026 (5 December → 4 January).
describe("a weekly line with a day (plan.md § Fields by kind, 09-content)", () => {
  const courses = byId(X.lines.courses);
  const on = (weekDay: number | null): Line => ({ ...courses, weekDay });
  const editor = {
    month: DEC,
    current: DEC,
    rules: RULES,
    accounts: W.accounts,
  };

  it("offers Pas de jour fixe, then Lundi … Dimanche", () => {
    expect(WEEK_DAY_OPTIONS).toEqual([
      { value: null, label: "Pas de jour fixe" },
      { value: 1, label: "Lundi" },
      { value: 2, label: "Mardi" },
      { value: 3, label: "Mercredi" },
      { value: 4, label: "Jeudi" },
      { value: 5, label: "Vendredi" },
      { value: 6, label: "Samedi" },
      { value: 7, label: "Dimanche" },
    ]);
  });

  it("the editor's sentence counts the day in the month shown", () => {
    expect(plain(editorSummary(on(3), editor))).toBe(
      "35 € chaque mercredi, soit 140 € en décembre (4 mercredis)",
    );
    expect(plain(editorSummary(on(1), editor))).toBe(
      "35 € chaque lundi, soit 175 € en décembre (5 lundis)",
    );
    expect(plain(editorSummary(on(7), editor))).toMatch(/\(5 dimanches\)$/);
    expect(
      plain(editorSummary(on(3), { ...editor, month: m("2027-01") })),
    ).toBe("35 € chaque mercredi, soit 175 € en janvier 2027 (5 mercredis)");
  });

  it("with no day, the editor's sentence is today's, unchanged", () => {
    expect(plain(editorSummary(on(null), editor))).toBe(
      "35 € chaque semaine, soit 155 € en décembre",
    );
  });

  it("writes the editor's sentence with a no-break space before €", () => {
    expect(editorSummary(on(3), editor)).toBe(
      "35 € chaque mercredi, soit 140 € en décembre (4 mercredis)",
    );
  });

  it("names one occurrence in the singular (a one-day transition month)", () => {
    // Start day 31, then 1 from février 2027: janvier is 31 Jan → 31 Jan, a Sunday.
    const rules = [
      { fromMonth: m("2025-01"), startDay: 31 },
      { fromMonth: m("2027-02"), startDay: 1 },
    ];
    const janvier = {
      month: m("2027-01"),
      current: DEC,
      rules,
      accounts: W.accounts,
    };
    expect(plain(editorSummary(on(7), janvier))).toBe(
      "35 € chaque dimanche, soit 35 € en janvier 2027 (1 dimanche)",
    );
    expect(plain(editorSummary(on(3), janvier))).toBe(
      "35 € chaque mercredi, soit 0 € en janvier 2027 (0 mercredi)",
    );
  });

  it("the Plan row's meta names the day", () => {
    expect(plain(weeklyMeta(3500, 3))).toBe("35 € chaque mercredi");
    expect(plain(weeklyMeta(3500, null))).toBe("35 € par semaine");
    expect(lineMeta(row(on(3), { planned: 14000 }), at)).toEqual({
      text: weeklyMeta(3500, 3),
      segments: null,
      icons: ["view_week"],
    });
  });

  it("the schedule summary's frequency is Chaque mercredi", () => {
    expect(scheduleSegments(on(3), at)[0]).toEqual({
      kind: "frequency",
      text: "Chaque mercredi",
    });
    expect(scheduleSummary(on(7), at)).toBe("Chaque dimanche");
    expect(scheduleSummary(on(null), at)).toBe("Chaque semaine");
  });

  it("the Plan row speaks the day", () => {
    expect(spokenLineLabel(row(on(3), { planned: 14000 }), at)).toBe(
      "Courses, 140 euros prévus, 35 euros chaque mercredi.",
    );
    expect(spokenLineLabel(row(on(null), { planned: 15500 }), at)).toBe(
      "Courses, 155 euros prévus, 35 euros par semaine.",
    );
  });

  it("a day left on a line that isn't weekly (an editor draft) is ignored", () => {
    const loyer = { ...byId(X.lines.loyer), weekDay: 3 };
    expect(scheduleSummary(loyer, at)).toBe(
      "Tous les mois, prélevé le 5, automatique",
    );
  });
});

describe("lineMeta (Line row, Plan variant)", () => {
  it("is the schedule summary with the mode's icon after it", () => {
    expect(lineMeta(row(byId(X.lines.loyer)), at)).toMatchObject({
      text: "Tous les mois, prélevé le 5, automatique",
      icons: ["bolt"],
    });
    expect(lineMeta(row(byId(X.lines.electricite)), at)).toMatchObject({
      icons: ["schedule"],
    });
    expect(lineMeta(row(byId(X.lines.sorties)), at)).toMatchObject({
      text: "Tous les mois",
      icons: [],
    });
  });

  it("shows a weekly line's weekly amount, with view_week for the frequency", () => {
    const courses = row(byId(X.lines.courses), { planned: 15500 });
    expect(lineMeta(courses, at)).toEqual({
      text: "35 € par semaine",
      segments: null,
      icons: ["view_week"],
    });
  });

  it("marks subscriptions and rollover", () => {
    expect(lineMeta(row(byId(X.lines.netflix)), at).icons).toEqual([
      "bolt",
      "autorenew",
    ]);
    expect(lineMeta(row(byId(X.lines.cadeaux)), at)).toMatchObject({
      text: "Tous les mois",
      icons: ["redo"],
    });
  });

  it("shows the usual amount when the month is overridden (no mode words, so no mode icon)", () => {
    const loyer = row(byId(X.lines.loyer), { planned: 0, override: 0 });
    expect(lineMeta(loyer, at)).toEqual({
      text: "780 € d’habitude",
      segments: null,
      icons: ["edit_calendar"],
    });
    const netflix = row(byId(X.lines.netflix), { override: 1599 });
    expect(lineMeta(netflix, at).icons).toEqual(["edit_calendar", "autorenew"]);
  });

  it("keeps a weekly line's weekly amount when the month has an extra", () => {
    const courses = row(byId(X.lines.courses), {
      planned: 17500,
      override: 2000,
    });
    expect(lineMeta(courses, at)).toEqual({
      text: "35 € par semaine",
      segments: null,
      icons: ["view_week", "edit_calendar"],
    });
  });

  it("says Archivée for an archived line, with no icons", () => {
    expect(lineMeta(row(byId(X.lines.loyer), { archived: true }), at)).toEqual({
      text: "Archivée",
      segments: null,
      icons: [],
    });
  });
});

describe("fitMeta", () => {
  const loyer = lineMeta(row(byId(X.lines.loyer)), at);

  it("keeps the mode's icon while its words show", () => {
    expect(fitMeta(loyer, 0)).toMatchObject({ icons: ["bolt"] });
    const pretAuto = lineMeta(row(byId(X.lines.pretAuto)), at);
    expect(fitMeta(pretAuto, 1)).toEqual({
      text: "Tous les mois, prélevé le 10, automatique",
      icons: ["bolt"],
    });
  });

  it("keeps the mode's icon when its words drop to fit (Line row § Meta icons)", () => {
    expect(fitMeta(loyer, 1)).toEqual({
      text: "Tous les mois, prélevé le 5",
      icons: ["bolt"],
    });
    expect(fitMeta(loyer, maxDrop(loyer))).toEqual({
      text: "Tous les mois",
      icons: ["bolt"],
    });
    const netflix = lineMeta(row(byId(X.lines.netflix)), at);
    expect(fitMeta(netflix, 1)).toEqual({
      text: "Tous les mois, prélevé le 15",
      icons: ["bolt", "autorenew"],
    });
  });

  it("shows no mode icon for a schedule with no mode segment", () => {
    const sorties = lineMeta(row(byId(X.lines.sorties)), at);
    expect(sorties.icons).not.toContain("bolt");
    expect(sorties.icons).not.toContain("schedule");
    expect(fitMeta(sorties, 0).icons).toEqual(sorties.icons);
  });

  it("knows how far a meta can shrink", () => {
    expect(maxDrop(loyer)).toBe(2);
    expect(maxDrop(lineMeta(row(byId(X.lines.sorties)), at))).toBe(0);
    expect(maxDrop(lineMeta(row(byId(X.lines.assuranceAuto)), at))).toBe(3);
    expect(maxDrop(lineMeta(row(byId(X.lines.courses)), at))).toBe(0);
  });
});

describe("spokenLineLabel (plan.md § Accessibility, R27)", () => {
  it("reads the amount and the schedule", () => {
    expect(spokenLineLabel(row(byId(X.lines.loyer)), at)).toBe(
      "Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique.",
    );
  });

  it("reads a weekly line's weekly amount (R27)", () => {
    expect(
      spokenLineLabel(row(byId(X.lines.courses), { planned: 15500 }), at),
    ).toBe("Courses, 155 euros prévus, 35 euros par semaine.");
  });

  it("reads a rollover carry", () => {
    expect(
      spokenLineLabel(
        row(byId(X.lines.cadeaux), { planned: 12000, carried: 3000 }),
        at,
      ),
    ).toBe(
      "Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre.",
    );
  });

  it("elides de before a vowel in a rollover carry (_reportés d’octobre_)", () => {
    expect(
      spokenLineLabel(
        row(byId(X.lines.cadeaux), {
          month: m("2026-11"),
          planned: 12000,
          carried: 3000,
        }),
        { month: m("2026-11"), current: DEC },
      ),
    ).toBe(
      "Cadeaux, 150 euros prévus en novembre, dont 30 reportés d’octobre.",
    );
  });

  it("reads an override with the usual amount", () => {
    expect(
      spokenLineLabel(
        row(byId(X.lines.loyer), {
          month: m("2027-01"),
          planned: 0,
          override: 0,
        }),
        { month: m("2027-01"), current: DEC },
      ),
    ).toBe("Loyer, 0 euro prévu en janvier 2027, 780 euros d’habitude.");
  });

  it("says archivée for an archived line, as the row shows", () => {
    expect(
      spokenLineLabel(row(byId(X.lines.loyer), { archived: true }), at),
    ).toBe("Loyer, 780 euros prévus, archivée.");
  });

  it("keeps a proper noun's capital mid-sentence only where there is one (none in the frequencies)", () => {
    expect(spokenLineLabel(row(byId(X.lines.assuranceAuto)), at)).toBe(
      "Assurance auto, 350 euros prévus, tous les ans, en juillet, prélevé le 30, automatique.",
    );
  });
});

// The override sheet's amount (plan.md § Month overrides; audit P15): a
// weekly line's is an extra on top of its month base, and says so.
describe("overrideAmountLabel", () => {
  const DEC = "2026-12" as MonthKey;
  it("a monthly line: the month's amount", () => {
    expect(overrideAmountLabel(false, "2027-01" as MonthKey, DEC)).toBe(
      "Montant",
    );
  });
  it("a weekly line: an extra for that month, signed", () => {
    expect(overrideAmountLabel(true, DEC, DEC)).toBe(
      "En plus ou en moins en décembre",
    );
    expect(overrideAmountLabel(true, "2027-01" as MonthKey, DEC)).toBe(
      "En plus ou en moins en janvier 2027",
    );
    expect(OVERRIDE_EXTRA_PLACEHOLDER).toBe("+0");
  });
});

// Audit round, lane shared-views, Task SV1: the one-line group's row (P4),
// the not-due row (S3) and the meta's pieces around the mode icon (S11).
describe("a one-line group's row (plan.md § Android layout notes, P4)", () => {
  const carburant = row(byId(X.lines.carburant));

  it("leads the meta with the line's name when it isn't the group's", () => {
    const meta = lineMeta(carburant, at, { groupName: "Transport" });
    expect(meta.text).toBe("Carburant, tous les mois");
    expect(fitMeta(meta, 0).text).toBe("Carburant, tous les mois");
  });

  it("reads the group first, then the line, as a line row", () => {
    expect(spokenLineLabel(carburant, at, { groupName: "Transport" })).toBe(
      "Transport, Carburant, 80 euros prévus, tous les mois.",
    );
  });

  it("names nothing twice when the line is named like its group", () => {
    const courses = row(byId(X.lines.courses), { planned: 15500 });
    expect(lineMeta(courses, at, { groupName: "Courses" })).toEqual(
      lineMeta(courses, at),
    );
    expect(spokenLineLabel(courses, at, { groupName: "Courses" })).toBe(
      "Courses, 155 euros prévus, 35 euros par semaine.",
    );
  });

  it("keeps the lead when schedule segments drop to fit", () => {
    const meta = lineMeta(row(byId(X.lines.pretAuto)), at, {
      groupName: "Crédits",
    });
    expect(meta.text).toBe(
      "Prêt auto, tous les mois, prélevé le 10, automatique, jusqu’à mars 2028",
    );
    expect(fitMeta(meta, 2)).toEqual({
      text: "Prêt auto, tous les mois, prélevé le 10",
      icons: ["bolt"],
    });
  });
});

describe("a yearly line not due this month (plan.md § Accessibility, S3)", () => {
  const stockage = row(byId(X.lines.stockageEnLigne), { planned: 2999 });
  const notDue = { dueMonth: m("2027-03") };

  it("keeps its schedule as meta", () => {
    expect(lineMeta(stockage, at, { notDue })).toEqual(lineMeta(stockage, at));
  });

  it("says when it falls and that it isn't this month", () => {
    expect(spokenLineLabel(stockage, at, { notDue })).toBe(
      "Stockage en ligne, 29 euros 99 prévus en mars, pas ce mois-ci.",
    );
    expect(spokenLineLabel(stockage, at, { notDue, groupName: "Cloud" })).toBe(
      "Cloud, Stockage en ligne, 29 euros 99 prévus en mars, pas ce mois-ci.",
    );
  });
});

describe("metaParts: the mode icon right after its words, no space before the comma (S11)", () => {
  it("splits around the mode icon, the rest starting with its comma", () => {
    const meta = lineMeta(row(byId(X.lines.voyage)), at);
    expect(metaParts(meta, 0)).toEqual({
      lead: "Tous les mois, versé le 5, à valider",
      modeIcon: "schedule",
      rest: ", jusqu’à juin 2027",
      icons: [],
    });
  });

  it("no rest when the bounds drop; the mode icon stays at the end once its words drop", () => {
    const meta = lineMeta(row(byId(X.lines.pretAuto)), at);
    expect(metaParts(meta, 1)).toEqual({
      lead: "Tous les mois, prélevé le 10, automatique",
      modeIcon: "bolt",
      rest: "",
      icons: [],
    });
    expect(metaParts(meta, 2)).toEqual({
      lead: "Tous les mois, prélevé le 10",
      modeIcon: null,
      rest: "",
      icons: ["bolt"],
    });
  });

  it("fixed text and flags after it", () => {
    const courses = lineMeta(
      row(byId(X.lines.courses), { planned: 15500 }),
      at,
    );
    const parts = metaParts(courses, 0);
    expect(plain(parts.lead)).toBe("35 € par semaine");
    expect(parts).toMatchObject({
      modeIcon: null,
      rest: "",
      icons: ["view_week"],
    });
    const netflix = lineMeta(row(byId(X.lines.netflix)), at);
    expect(metaParts(netflix, 0)).toEqual({
      lead: "Tous les mois, prélevé le 15, automatique",
      modeIcon: "bolt",
      rest: "",
      icons: ["autorenew"],
    });
  });

  it("carries a one-line group's lead", () => {
    const meta = lineMeta(row(byId(X.lines.voyage)), at, {
      groupName: "Épargne",
    });
    expect(metaParts(meta, 0)).toMatchObject({
      lead: "Voyage, tous les mois, versé le 5, à valider",
      rest: ", jusqu’à juin 2027",
    });
  });
});

// Audit round, lane shared-views, Task SV2: the editor names this month's
// amount (P10), the override sheet's result (P15) and its months (P16).
describe("editorSummary on an account with a month of its own (owner round 3)", () => {
  const world = ownMonthWorld(2);
  const courses = world.lines.find((l) => l.id === X.lines.courses);
  const ctx = { month: DEC, current: DEC, rules: RULES };

  it("Courses counts 5 Wednesdays in décembre, the budget's 4", () => {
    if (!courses) throw new Error("no line");
    expect(
      plain(editorSummary(courses, { ...ctx, accounts: world.accounts })),
    ).toBe("35 € chaque mercredi, soit 175 € en décembre (5 mercredis)");
    expect(
      plain(editorSummary(courses, { ...ctx, accounts: W.accounts })),
    ).toBe("35 € chaque mercredi, soit 140 € en décembre (4 mercredis)");
  });

  it("its usual month amount is its own: 175 € with no override names nothing", () => {
    if (!courses) throw new Error("no line");
    expect(
      plain(
        editorSummary(
          courses,
          { ...ctx, accounts: world.accounts },
          { month: DEC, planned: 17500, carried: 0, override: 0 },
        ),
      ),
    ).toBe("35 € chaque mercredi, soit 175 € en décembre (5 mercredis)");
  });
});

describe("editorSummary with this month's amount (plan.md § Line editor, P10)", () => {
  const editor = {
    month: DEC,
    current: DEC,
    rules: RULES,
    accounts: W.accounts,
  };

  it("a rollover: _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_", () => {
    const sentence = editorSummary(byId(X.lines.cadeaux), editor, {
      month: DEC,
      planned: 12000,
      carried: 3000,
      override: null,
    });
    expect(plain(sentence)).toBe(
      "120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre",
    );
    // French typography: a narrow no-break space before the semicolon.
    expect(sentence).toContain(" ; ");
  });

  it("an override: _780 € tous les mois, prélevé le 5 ; 820 € en juillet 2027, montant différent pour ce mois_", () => {
    const jul = m("2027-07");
    expect(
      plain(
        editorSummary(
          byId(X.lines.loyer),
          { ...editor, month: jul },
          { month: jul, planned: 82000, carried: 0, override: 82000 },
        ),
      ),
    ).toBe(
      "780 € tous les mois, prélevé le 5 ; 820 € en juillet 2027, montant différent pour ce mois",
    );
  });

  it("an overspent carry: the part in words, never a minus", () => {
    expect(
      plain(
        editorSummary(byId(X.lines.cadeaux), editor, {
          month: DEC,
          planned: 12000,
          carried: -1000,
          override: null,
        }),
      ),
    ).toBe(
      "120 € tous les mois ; 110 € en décembre, 10 € en moins, reportés de novembre",
    );
  });

  it("a carry and an override: the override's amount, the carry kept (audit round)", () => {
    expect(
      plain(
        editorSummary(byId(X.lines.cadeaux), editor, {
          month: DEC,
          planned: 13000,
          carried: 3000,
          override: 13000,
        }),
      ),
    ).toBe(
      "120 € tous les mois ; 160 € en décembre, montant différent pour ce mois, dont 30 € reportés de novembre",
    );
    expect(
      plain(
        editorSummary(byId(X.lines.cadeaux), editor, {
          month: DEC,
          planned: 14000,
          carried: -1000,
          override: 14000,
        }),
      ),
    ).toBe(
      "120 € tous les mois ; 130 € en décembre, montant différent pour ce mois, 10 € en moins, reportés de novembre",
    );
  });

  it("a weekly extra, against the month's base", () => {
    expect(
      plain(
        editorSummary(byId(X.lines.courses), editor, {
          month: DEC,
          planned: 17500,
          carried: 0,
          override: 2000,
        }),
      ),
    ).toBe(
      "35 € chaque semaine, soit 155 € en décembre ; 175 € en décembre, montant différent pour ce mois",
    );
  });

  it("unchanged when the month's amount is the usual one, or has no reason to differ", () => {
    const loyer = byId(X.lines.loyer);
    const usual = editorSummary(loyer, editor);
    expect(
      editorSummary(loyer, editor, {
        month: DEC,
        planned: 78000,
        carried: 0,
        override: 78000,
      }),
    ).toBe(usual);
    // An instalment's last payment differs with no override and no carry.
    expect(
      editorSummary(loyer, editor, {
        month: DEC,
        planned: 70000,
        carried: 0,
        override: null,
      }),
    ).toBe(usual);
    const courses = byId(X.lines.courses);
    expect(
      editorSummary(courses, editor, {
        month: DEC,
        planned: 15500,
        carried: 0,
        override: 0,
      }),
    ).toBe(editorSummary(courses, editor));
  });
});

describe("overrideResult (plan.md § Month overrides, P15)", () => {
  const JAN = m("2027-01");

  it("what the month becomes against what it would have been", () => {
    expect(
      plain(
        overrideResult({
          name: "Loyer",
          month: JAN,
          amount: 82000,
          usual: 78000,
        }),
      ),
    ).toBe("Loyer : 820 € en janvier au lieu de 780 €");
  });

  it("a weekly line: its month base plus the extra, against the base", () => {
    expect(
      plain(
        overrideResult({
          name: "Courses",
          month: JAN,
          amount: 15500 + 2000,
          usual: 15500,
        }),
      ),
    ).toBe("Courses : 175 € en janvier au lieu de 155 €");
  });

  it("names the month with its year when it isn't the current one (audit round)", () => {
    const DEC_2026 = m("2026-12");
    expect(
      plain(
        overrideResult({
          name: "Loyer",
          month: JAN,
          amount: 82000,
          usual: 78000,
          current: DEC_2026,
        }),
      ),
    ).toBe("Loyer : 820 € en janvier 2027 au lieu de 780 €");
    expect(
      plain(
        overrideResult({
          name: "Loyer",
          month: DEC_2026,
          amount: 78000,
          usual: 78000,
          current: DEC_2026,
        }),
      ),
    ).toBe("Loyer : 780 € en décembre");
  });

  it("the usual amount alone when the field is empty or equal to it", () => {
    const sentence = overrideResult({
      name: "Loyer",
      month: JAN,
      amount: 78000,
      usual: 78000,
    });
    expect(plain(sentence)).toBe("Loyer : 780 € en janvier");
    expect(sentence).toContain("Loyer : ");
  });
});

describe("overrideMonths (plan.md § Month overrides, P16)", () => {
  const TODAY = "2026-12-10" as IsoDate;

  it("on 10 décembre with novembre closed: décembre first, then 11 more", () => {
    const months = overrideMonths(TODAY, RULES, W.closes);
    expect(months[0]).toBe("2026-12");
    expect(months).toHaveLength(12);
    expect(months.at(-1)).toBe("2027-11");
    for (const c of W.closes) expect(months).not.toContain(c.month);
  });

  it("past open months first when there are some (novembre reopened)", () => {
    const closes = W.closes.map((c) =>
      c.month === "2026-11"
        ? { ...c, reopenedAt: "2026-12-08T10:00:00.000Z" }
        : c,
    );
    const months = overrideMonths(TODAY, RULES, closes);
    expect(months.slice(0, 2)).toEqual(["2026-11", "2026-12"]);
    expect(months).toHaveLength(13);
  });

  it("no month before the first rule", () => {
    expect(overrideMonths(TODAY, RULES, [])[0]).toBe("2026-07");
    expect(
      overrideMonths(TODAY, [{ fromMonth: DEC, startDay: 5 }], [])[0],
    ).toBe("2026-12");
  });
});
