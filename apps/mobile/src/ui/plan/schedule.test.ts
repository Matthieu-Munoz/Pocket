import type { Line, MonthKey, PlannedLine } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  fitMeta,
  fitSegments,
  joinSegments,
  lineMeta,
  maxDrop,
  scheduleSegments,
  scheduleSummary,
} from "./schedule";

const m = (s: string) => s as MonthKey;

const X = exampleIds;
const byId = (id: string) => W.lines.find((l) => l.id === id) as Line;
const at = { month: m("2026-12"), currentMonth: m("2026-12") } as const;

const planned = (
  line: Line,
  extra: Partial<PlannedLine> = {},
): PlannedLine => ({
  line,
  month: m("2026-12"),
  planned: line.amount,
  override: null,
  carried: 0,
  dueDate: null,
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

  it("says Impôts, a one-off in another year", () => {
    const impots: Line = {
      ...byId(X.lines.electricite),
      name: "Impôts",
      frequency: "once",
      anchorMonth: m("2027-09"),
      dueDay: 15,
    };
    expect(scheduleSummary(impots, at)).toBe(
      "Une seule fois, en septembre 2027, prélevé le 15, à valider",
    );
    expect(
      scheduleSummary(
        { ...impots, anchorMonth: m("2026-12") },
        { month: m("2026-12"), currentMonth: m("2026-12") },
      ),
    ).toBe("Une seule fois, en décembre, prélevé le 15, à valider");
  });

  it("lists the months of an every-N line from its anchor", () => {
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

  it("names a start still to come, with the year when it isn't this year", () => {
    const later: Line = { ...byId(X.lines.sorties), startMonth: m("2027-03") };
    expect(scheduleSummary(later, at)).toBe(
      "Tous les mois, à partir de mars 2027",
    );
    expect(
      scheduleSummary(
        { ...later, startMonth: m("2026-12") },
        { month: m("2026-11"), currentMonth: m("2026-11") },
      ),
    ).toBe("Tous les mois, à partir de décembre");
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
      scheduleSummary(voyage, {
        month: m("2027-01"),
        currentMonth: m("2027-01"),
      }),
    ).toBe("Tous les mois, versé le 5, à valider, jusqu’à juin");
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
        { month: m("2026-07"), currentMonth: m("2026-07") },
      ),
    ).toBe("Tous les mois, à partir d’août");
  });

  it("says d’avril à juillet, d’octobre 2026 à … for an instalment range", () => {
    const ordinateur: Line = {
      ...byId(X.lines.ordinateur),
      startMonth: m("2027-04"),
      endMonth: m("2027-07"),
    };
    const april = { month: m("2027-04"), currentMonth: m("2027-04") } as const;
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

describe("lineMeta (Line row, Plan variant)", () => {
  it("is the schedule summary with the mode's icon after it", () => {
    expect(lineMeta(planned(byId(X.lines.loyer)), at)).toMatchObject({
      text: "Tous les mois, prélevé le 5, automatique",
      icons: ["bolt"],
    });
    expect(lineMeta(planned(byId(X.lines.electricite)), at)).toMatchObject({
      icons: ["schedule"],
    });
    expect(lineMeta(planned(byId(X.lines.sorties)), at)).toMatchObject({
      text: "Tous les mois",
      icons: [],
    });
  });

  it("shows a weekly line's weekly amount, with view_week for the frequency", () => {
    const courses = planned(byId(X.lines.courses), { planned: 15500 });
    expect(lineMeta(courses, at)).toEqual({
      text: "35\u00a0€ par semaine",
      segments: null,
      icons: ["view_week"],
    });
  });

  it("marks subscriptions and rollover", () => {
    expect(lineMeta(planned(byId(X.lines.netflix)), at).icons).toEqual([
      "bolt",
      "autorenew",
    ]);
    expect(lineMeta(planned(byId(X.lines.cadeaux)), at)).toMatchObject({
      text: "Tous les mois",
      icons: ["redo"],
    });
  });

  it("shows the usual amount when the month is overridden (no mode words, so no mode icon)", () => {
    const loyer = planned(byId(X.lines.loyer), { planned: 0, override: 0 });
    expect(lineMeta(loyer, at)).toEqual({
      text: "780\u00a0€ d’habitude",
      segments: null,
      icons: ["edit_calendar"],
    });
    const netflix = planned(byId(X.lines.netflix), { override: 1599 });
    expect(lineMeta(netflix, at).icons).toEqual(["edit_calendar", "autorenew"]);
  });

  it("keeps a weekly line's weekly amount when the month has an extra", () => {
    const courses = planned(byId(X.lines.courses), {
      planned: 17500,
      override: 2000,
    });
    expect(lineMeta(courses, at)).toEqual({
      text: "35\u00a0€ par semaine",
      segments: null,
      icons: ["view_week", "edit_calendar"],
    });
  });
});

describe("fitMeta", () => {
  const loyer = lineMeta(planned(byId(X.lines.loyer)), at);

  it("keeps the mode's icon while its words show", () => {
    expect(fitMeta(loyer, 0)).toMatchObject({ icons: ["bolt"] });
    const pretAuto = lineMeta(planned(byId(X.lines.pretAuto)), at);
    expect(fitMeta(pretAuto, 1)).toEqual({
      text: "Tous les mois, prélevé le 10, automatique",
      icons: ["bolt"],
    });
    expect(fitMeta(loyer, 1)).toEqual({
      text: "Tous les mois, prélevé le 5",
      icons: [],
    });
  });

  it("drops the mode's icon with its words, keeps the flags", () => {
    const netflix = lineMeta(planned(byId(X.lines.netflix)), at);
    expect(fitMeta(netflix, 1)).toEqual({
      text: "Tous les mois, prélevé le 15",
      icons: ["autorenew"],
    });
  });

  it("knows how far a meta can shrink", () => {
    expect(maxDrop(loyer)).toBe(2);
    expect(maxDrop(lineMeta(planned(byId(X.lines.sorties)), at))).toBe(0);
    expect(maxDrop(lineMeta(planned(byId(X.lines.assuranceAuto)), at))).toBe(3);
    expect(maxDrop(lineMeta(planned(byId(X.lines.courses)), at))).toBe(0);
  });
});
