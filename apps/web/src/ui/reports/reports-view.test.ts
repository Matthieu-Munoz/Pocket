// Rapports' words on the example world's 10 December (the lock's numbers:
// docs/design/prototypes/README.md § Rapports, prototypes/rapports/shots),
// and the reader's keys (reports.chart.select-a-month).
import {
  type IsoDate,
  type MonthKey,
  NBSP,
  type ReportMonth,
  rapportsView,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { plannedMargin, prevoirGroup } from "./prevoir";
import {
  barLineRows,
  barRows,
  columnLabels,
  footText,
  monthUnplannedRows,
  pocketWords,
  reportsData,
  unplannedRows,
  whereTitle,
} from "./reports-view";

const TODAY = "2026-12-10" as IsoDate;
const sp = (s: string) => s.replace(/[  ]/g, " ");
const state = stateFromWorld(W);
const data = reportsData(state, TODAY);
if (!data) throw new Error("the example world has its rules");
const { months } = data.bundle;
const all = rapportsView(months, null);
const october = rapportsView(months, "2026-10" as MonthKey);

describe("the pocket", () => {
  it("all the closed months: the lock's figure, its sentence and the yellow key", () => {
    const w = pocketWords(all);
    expect(sp(w.label)).toBe("Épargné de juillet à novembre");
    expect(w.amount).toBe(220908);
    expect(sp(w.sentence)).toBe("442 € par mois, 17 % de tes revenus");
    expect(sp(w.key ?? "")).toBe("dont 592,40 € de restes du mois");
    expect(sp(w.value)).toBe("tous les mois clôturés, 2 209,08 € épargnés");
  });

  it("octobre read: the best of the months, its own leftover", () => {
    const w = pocketWords(october);
    expect(sp(w.label)).toBe("Épargné en octobre");
    expect(w.amount).toBe(56017);
    expect(sp(w.sentence)).toBe("22 % de tes revenus, ton meilleur mois");
    expect(sp(w.key ?? "")).toBe("dont 231 € de reste du mois");
    expect(sp(w.value)).toBe("octobre, 560,17 € épargnés");
  });

  it("the month in progress read: _En cours_ with what is planned, no key", () => {
    const w = pocketWords(rapportsView(months, "2026-12" as MonthKey));
    expect(sp(w.sentence)).toBe("En cours, 300 € prévus");
    expect(w.key).toBeNull();
  });

  it("the columns: the month's short name under six, initials from eight", () => {
    expect(columnLabels(all.columns)).toEqual([
      "juil.",
      "août",
      "sept.",
      "oct.",
      "nov.",
      "déc.",
    ]);
    expect(columnLabels(all.columns, true)).toEqual([
      "J",
      "A",
      "S",
      "O",
      "N",
      "D",
    ]);
    const eight = [...all.columns, ...all.columns.slice(0, 2)];
    expect(columnLabels(eight).slice(0, 3)).toEqual(["J", "A", "S"]);
  });
});

describe("Où sont passés tes 2 580 €", () => {
  it("all months: four bars by their average, largest first, whole euros", () => {
    expect(
      barRows(all).map((b) => [b.name, sp(b.amount), b.usual, sp(b.label)]),
    ).toEqual([
      ["À date fixe", "1 189 €", null, "À date fixe, 1 189 € par mois"],
      ["Hors plan", "484 €", null, "Hors plan, 484 € par mois"],
      ["Au fil du mois", "461 €", null, "Au fil du mois, 461 € par mois"],
      ["Épargné", "442 €", null, "Épargné, 442 € par mois"],
    ]);
    // The longest is full; the others by their share of it.
    expect(barRows(all).map((b) => Math.round(b.level * 100))).toEqual([
      100, 41, 39, 37,
    ]);
    expect(sp(whereTitle(data, all))).toBe("Où sont passés tes 2 580 €");
    expect(sp(footText(all))).toBe(
      "2 135 € dépensés par mois, 18 € gardés pour décembre.",
    );
  });

  it("octobre: the same order, to the cent, _d’habitude_ beside the two far ones", () => {
    expect(
      barRows(october).map((b) => [
        b.name,
        sp(b.amount),
        b.usual && sp(b.usual),
      ]),
    ).toEqual([
      ["À date fixe", "1 188,48 €", null],
      ["Hors plan", "351,35 €", "d’habitude 484 €"],
      ["Au fil du mois", "480 €", null],
      ["Épargné", "560,17 €", "d’habitude 442 €"],
    ]);
    expect(sp(barRows(october)[1]?.label ?? "")).toBe(
      "Hors plan, 351,35 €, d’habitude 484 €",
    );
    expect(sp(footText(october))).toBe("2 019,83 € dépensés.");
  });

  it("septembre took what août kept: _venaient d’août_", () => {
    expect(sp(footText(rapportsView(months, "2026-09" as MonthKey)))).toBe(
      "2 343,83 € dépensés, 188 € venaient d’août.",
    );
  });

  it("décembre so far: _jusqu’ici_", () => {
    expect(sp(footText(rapportsView(months, "2026-12" as MonthKey)))).toBe(
      "1 290,70 € dépensés jusqu’ici.",
    );
  });

  it("Au fil du mois opened: each line, its amount and its plan when it differs", () => {
    const rows = barLineRows(data, "everyday", null);
    expect(
      rows.map((r) => [r.name, sp(r.amount), r.planned && sp(r.planned)]),
    ).toEqual([
      ["Courses", "151 €", "sur 153 €"],
      ["Cadeaux", "114 €", "sur 120 €"],
      ["Carburant", "78 €", "sur 80 €"],
      ["Sorties", "58 €", "sur 60 €"],
      ["Animaux", "40 €", null],
      ["Coiffeur", "20 €", "sur 25 €"],
    ]);
    // Décembre is drawn to its plan, filled to what is spent so far.
    const courses = rows[0];
    expect(courses?.columns.at(-1)).toEqual({
      month: "2026-12",
      height: 1,
      fill: 6430 / 15500,
      dim: false,
    });
    expect(courses?.color).toBe("menthe");
  });

  it("Épargné opened ends with _Restes du mois_ in yellow; Hors plan is one row", () => {
    const saved = barLineRows(data, "saved", null);
    expect(saved.at(-1)?.name).toBe("Restes du mois");
    expect(saved.at(-1)?.color).toBeNull();
    expect(sp(saved.at(-1)?.amount ?? "")).toBe("118 €");
    const off = barLineRows(data, "unplanned", "2026-10" as MonthKey);
    expect(off.map((r) => [r.name, sp(r.amount)])).toEqual([
      ["Hors plan", "351,35 €"],
    ]);
    expect(off[0]?.columns.map((c) => c.dim)).toEqual([
      true,
      true,
      true,
      false,
      true,
      true,
    ]);
  });
});

/** The lock's own purchases outside the plan (prototypes/rapports/app.js). */
function withPurchases(base: readonly ReportMonth[]): ReportMonth[] {
  const P: [string, number][][] = [
    [
      ["Réparation de la voiture", 19972],
      ["Concert", 13800],
      ["Valise", 8990],
      ["Pharmacie", 1840],
      ["Pressing", 1650],
      ["Parking", 900],
    ],
    [
      ["Tente", 15900],
      ["Chaussures", 13575],
      ["Location de vélos", 6200],
      ["Pharmacie", 2310],
      ["Parking", 1450],
    ],
    [
      ["Lave-linge", 42900],
      ["Manteau", 13990],
      ["Fournitures", 5175],
      ["Pharmacie", 3120],
      ["Pressing", 1850],
      ["Parking", 1000],
    ],
    [
      ["Entretien de la chaudière", 13400],
      ["Dentiste", 12000],
      ["Livres", 5195],
      ["Pharmacie", 1990],
      ["Pressing", 1700],
      ["Parking", 850],
    ],
    [
      ["Lunettes", 26400],
      ["Plombier", 12765],
      ["Réparation du vélo", 8990],
      ["Pressing", 1850],
      ["Parking", 1200],
      ["Pharmacie", 1200],
    ],
    [
      ["Quincaillerie", 2110],
      ["Cordonnerie", 1400],
      ["Pharmacie", 740],
    ],
  ];
  return base.map((m, i) => ({
    ...m,
    purchases: (P[i] ?? []).map(([name, amount], k) => ({
      transactionId: `${m.month}-${k}` as never,
      name,
      date: `${m.month}-10` as IsoDate,
      amount,
    })),
  }));
}

describe("Ce qui n’était pas prévu", () => {
  const lock = withPurchases(months);
  const view = rapportsView(lock, null);

  it("rounds only once for whole-euro averages", () => {
    const source = rapportsView(lock, null);
    if (!source.unplanned) throw new Error("Missing habits");
    const habit = source.unplanned.habits[0];
    if (!habit) throw new Error("Missing one-offs");
    for (const [total, expected] of [
      [6999, 17],
      [7000, 18],
      [7001, 18],
    ] as const) {
      const sample = {
        ...source,
        closedCount: 4,
        unplanned: {
          ...source.unplanned,
          habits: [{ ...habit, total, perMonth: Math.round(total / 4) }],
        },
      };
      const row = unplannedRows(sample, data)?.rows[0];
      expect(row?.amount.replace(/\s/g, " ")).toBe(`${expected} €`);
    }
  });

  it("the margin's share, _Achats ponctuels_ first, then what comes back", () => {
    const u = unplannedRows(view, data);
    expect(u?.share).toEqual({
      bold: `82${NBSP}% de ta marge`,
      rest: " y passe.",
    });
    expect(
      u?.rows.map((r) => [r.name, sp(r.meta), sp(r.amount), r.key]),
    ).toEqual([
      ["Achats ponctuels", "15 en 5 mois", "439 €", "oneOff"],
      ["Pharmacie", "5 mois sur 5", "21 €", "pharmacie"],
      ["Pressing", "4 mois sur 5", "14 €", "pressing"],
      ["Parking", "5 mois sur 5", "11 €", "parking"],
    ]);
  });

  it("combines a habit's purchases within a month before listing the months", () => {
    const base = withPurchases(months);
    const september = base.find((m) => m.month === "2026-09");
    const rx = september?.purchases.find((p) => p.name === "Pharmacie");
    if (!rx || !september) throw new Error("Missing September");
    september.purchases.push({
      ...rx,
      amount: 3000,
      transactionId: "second" as never,
    });
    const row = unplannedRows(rapportsView(base, null), data)?.rows.find(
      (r) => r.key === "pharmacie",
    );
    expect(
      row?.purchases
        .filter((p) => p.name === "Septembre")
        .map((p) => sp(p.amount)),
    ).toEqual(["61,20 €"]);
    expect(row?.purchases.at(-1)?.name).toBe("Juillet");
  });

  it("opened: the five largest with their month, or a habit's months; then _Prévoir_", () => {
    const [oneOffs, pharmacie] = unplannedRows(view, data)?.rows ?? [];
    expect(
      oneOffs?.purchases.map((p) => [p.name, p.month, sp(p.amount)]),
    ).toEqual([
      ["Lave-linge", "septembre", "429 €"],
      ["Lunettes", "novembre", "264 €"],
      ["Réparation de la voiture", "juillet", "199,72 €"],
      ["Tente", "août", "159 €"],
      ["Manteau", "septembre", "139,90 €"],
    ]);
    expect(sp(oneOffs?.plan ?? "")).toBe("Prévoir 440 € par mois");
    expect(
      pharmacie?.purchases.map((p) => [p.name, p.month, sp(p.amount)]),
    ).toEqual([
      ["Novembre", null, "12 €"],
      ["Octobre", null, "19,90 €"],
      ["Septembre", null, "31,20 €"],
      ["Août", null, "23,10 €"],
      ["Juillet", null, "18,40 €"],
    ]);
    expect(sp(pharmacie?.plan ?? "")).toBe("Prévoir 25 € par mois");
  });

  it("once planned, the sentence replaces the button", () => {
    const planned = {
      ...data,
      planned: new Map([
        [
          "oneOff",
          {
            lineId: X.lines.sorties,
            amount: 44000,
            from: "2027-01" as MonthKey,
          },
        ],
      ]),
    };
    const [oneOffs] = unplannedRows(view, planned)?.rows ?? [];
    expect(oneOffs?.plan).toBeNull();
    expect(sp(oneOffs?.inPlan ?? "")).toBe(
      "440 € par mois dans ton plan dès janvier.",
    );
    // It leads to that line, in the month it starts (HZ-44).
    expect(oneOffs?.inPlanHref).toBe(
      `/plan?month=2027-01&line=${X.lines.sorties}`,
    );
  });

  it("a one-off opens its operation; a habit's month is no operation (HZ-37)", () => {
    const [oneOffs, pharmacie] = unplannedRows(view, data)?.rows ?? [];
    expect(oneOffs?.purchases[0]?.href).toBe(
      `/activity?month=2026-09&tx=${oneOffs?.purchases[0]?.key}`,
    );
    expect(pharmacie?.purchases.every((p) => p.href === null)).toBe(true);
  });

  it("a month's purchases, its others and its late ones each lead to theirs (HZ-38, 39, 40)", () => {
    const oct = monthUnplannedRows(rapportsView(lock, "2026-10" as MonthKey));
    expect(oct?.rows[0]?.href).toBe(
      `/activity?month=2026-10&tx=${oct?.rows[0]?.key}`,
    );
    expect(oct?.rows.at(-1)?.href).toBe(
      "/activity?month=2026-10&period=counted&unplanned=1",
    );
    const nov = monthUnplannedRows(rapportsView(months, "2026-11" as MonthKey));
    expect(nov?.lateHref).toBe("/activity?month=2026-11&afterClose=1");
  });

  it("a purchase with only a description is shown by it", () => {
    const nov = months.map((m) => ({
      ...m,
      purchases: m.purchases.map((p) => ({ ...p, description: "Clé" })),
    }));
    expect(
      monthUnplannedRows(rapportsView(nov, "2026-11" as MonthKey))?.rows[0]
        ?.name,
    ).toBe("Clé");
  });

  it("nothing comes back and too few one-offs: no section", () => {
    expect(unplannedRows(all, data)).toBeNull();
  });

  it("a month read: _Pas prévu en octobre_, the four largest, then the others together", () => {
    const m = monthUnplannedRows(rapportsView(lock, "2026-10" as MonthKey));
    expect(m?.title).toBe("Pas prévu en octobre");
    expect(m?.rows.map((r) => [r.name, sp(r.amount)])).toEqual([
      ["Entretien de la chaudière", "134 €"],
      ["Dentiste", "120 €"],
      ["Livres", "51,95 €"],
      ["Pharmacie", "19,90 €"],
      ["2 autres", "25,50 €"],
    ]);
    expect(m?.late).toBeNull();
    // Novembre's 12 € came after its close (the example world's own).
    const nov = monthUnplannedRows(rapportsView(months, "2026-11" as MonthKey));
    expect(nov?.rows.map((r) => [r.name, sp(r.amount)])).toEqual([
      ["Sans nom", "12 €"],
    ]);
    expect(sp(nov?.late ?? "")).toBe("Dont 12 € ajoutés après la clôture.");
  });
});

describe("an opened bar's lines lead somewhere (HZ-33, 35, 36)", () => {
  const oct = "2026-10" as MonthKey;

  it("a line: its operations, of the month read or of every month", () => {
    const [read] = barLineRows(data, "everyday", oct);
    expect(read?.href).toBe(
      `/activity?month=2026-10&focus=${read?.key}&period=counted`,
    );
    const [every] = barLineRows(data, "everyday", null);
    expect(every?.href).toBe(`/activity?line=${every?.key}`);
    expect(barLineRows(data, "unplanned", null)[0]?.href).toBe(
      "/activity?unplanned=1",
    );
  });

  it("_Restes du mois_: the closed month's close, and nowhere otherwise", () => {
    expect(barLineRows(data, "saved", oct).at(-1)).toMatchObject({
      key: "leftover",
      href: "/close/2026-10",
    });
    expect(barLineRows(data, "saved", null).at(-1)?.href).toBeNull();
    const current = barLineRows(data, "saved", "2026-12" as MonthKey);
    expect(current.at(-1)?.href).toBeNull();
  });

  it("older months than the twelve shown stay out of every link", () => {
    const since = { ...data, since: "2026-01-05" as IsoDate };
    expect(barLineRows(since, "everyday", null)[0]?.href).toMatch(
      /^\/activity\?line=[^&]+&from=2026-01-05$/,
    );
    expect(barLineRows(since, "unplanned", null)[0]?.href).toBe(
      "/activity?unplanned=1&from=2026-01-05",
    );
    expect(data.since).toBeNull();
  });

  it("since: the first day of the first month shown", () => {
    const later = reportsData(state, "2027-09-10" as IsoDate);
    expect(later?.bundle.months).toHaveLength(12);
    expect(later?.since?.slice(0, 7)).toBe(later?.bundle.months[0]?.month);
  });
});

/**
 * The example world with lines and overrides of its own; `frozen`: what
 * novembre's close froze for those lines (by id), as it does for a line
 * in the plan when the month closes.
 */
function plannedOf(
  lines: (typeof W.lines)[number][],
  overrides: (typeof W.overrides)[number][] = [],
  frozen: Record<string, number> = {},
) {
  const closes = W.closes.map((c) =>
    c.month === "2026-11"
      ? {
          ...c,
          snapshot: {
            ...c.snapshot,
            lines: [
              ...c.snapshot.lines,
              ...lines
                .filter((l) => frozen[l.id] !== undefined)
                .map((l) => ({
                  lineId: l.id,
                  kind: l.kind,
                  planned: frozen[l.id] ?? 0,
                  actual: 0,
                  rolloverCarry: 0,
                })),
            ],
          },
        }
      : c,
  );
  const d = reportsData(
    stateFromWorld({
      ...W,
      lines: [...W.lines, ...lines],
      overrides: [...W.overrides, ...overrides],
      closes,
    }),
    TODAY,
  );
  if (!d) throw new Error("rules");
  return d;
}
const sorties = W.lines.find((l) => l.id === X.lines.sorties);
if (!sorties) throw new Error("Sorties");
const stamp = { createdAt: sorties.createdAt, updatedAt: sorties.updatedAt };
const newLine = (name: string, amount: number, startMonth: string) => ({
  ...sorties,
  id: "01939a00-0000-7000-8000-00000000f001" as typeof sorties.id,
  name,
  amount,
  startMonth: startMonth as MonthKey,
  anchorMonth: startMonth as MonthKey,
});
const override = (lineId: string, month: string, amount: number) => ({
  ...stamp,
  id: `01939a00-0000-7000-8000-000000${month.replace("-", "")}` as typeof sorties.id,
  lineId: lineId as typeof sorties.id,
  month: month as MonthKey,
  amount,
});

describe("_dès_: only for a lasting change, at what the plan gives every month from then (D14 XV2)", () => {
  const lock = rapportsView(withPurchases(months), null);
  const rowOf = (d: ReturnType<typeof plannedOf>, key: string) =>
    unplannedRows(lock, d)?.rows.find((r) => r.key === key);

  it("a line that starts in janvier: _dès janvier_ with its amount", () => {
    const d = plannedOf([newLine("Pharmacie", 2500, "2027-01")]);
    const row = rowOf(d, "pharmacie");
    expect(row?.plan).toBeNull();
    expect(sp(row?.inPlan ?? "")).toBe(
      "25 € par mois dans ton plan dès janvier.",
    );
  });

  it("its janvier alone changed by an override: still its monthly amount, not the override's", () => {
    const line = newLine("Pharmacie", 2500, "2027-01");
    const d = plannedOf([line], [override(line.id, "2027-01", 3000)]);
    expect(sp(rowOf(d, "pharmacie")?.inPlan ?? "")).toBe(
      "25 € par mois dans ton plan dès janvier.",
    );
  });

  it("an old line with janvier alone overridden: a one-month change, no _dès_", () => {
    const line = {
      ...newLine("Imprévus", 20000, "2026-07"),
      catchesUnplanned: true,
    };
    const d = plannedOf([line], [override(line.id, "2027-01", 30000)]);
    const row = rowOf(d, "oneOff");
    expect(row?.inPlan).toBeNull();
    expect(sp(row?.plan ?? "")).toBe("Prévoir 440 € par mois");
  });

  it("an old line with décembre alone overridden (_Ce mois-ci seulement_): a one-month change, no _dès_", () => {
    const line = {
      ...newLine("Imprévus", 20000, "2026-07"),
      catchesUnplanned: true,
    };
    // Novembre closed at its own amount: the line was not raised.
    const d = plannedOf([line], [override(line.id, "2026-12", 30000)], {
      [line.id]: 20000,
    });
    const row = rowOf(d, "oneOff");
    expect(row?.inPlan).toBeNull();
    expect(sp(row?.plan ?? "")).toBe("Prévoir 440 € par mois");
  });

  it("a habit's line with décembre alone overridden: no _dès_, no second line", () => {
    const line = newLine("Pharmacie", 2500, "2026-07");
    const d = plannedOf([line], [override(line.id, "2026-12", 4000)], {
      [line.id]: 2500,
    });
    const row = rowOf(d, "pharmacie");
    expect(row?.plan).toBeNull();
    expect(row?.inPlan).toBeNull();
  });

  it("raised from janvier with janvier alone overridden: _dès février_ at the new amount", () => {
    const line = {
      ...newLine("Imprévus", 44000, "2026-07"),
      catchesUnplanned: true,
    };
    const d = plannedOf(
      [line],
      [
        override(line.id, "2026-12", 20000),
        override(line.id, "2027-01", 50000),
      ],
      { [line.id]: 20000 },
    );
    const row = rowOf(d, "oneOff");
    expect(row?.plan).toBeNull();
    expect(sp(row?.inPlan ?? "")).toBe(
      "440 € par mois dans ton plan dès février.",
    );
  });

  it("a line in the plan since juillet says no _dès_ and offers no second line", () => {
    const d = plannedOf([newLine("Pharmacie", 2500, "2026-07")]);
    const row = rowOf(d, "pharmacie");
    expect(row?.plan).toBeNull();
    expect(row?.inPlan).toBeNull();
  });

  it("an old surprises line: _Prévoir_ changes its amount, no _dès_", () => {
    const d = plannedOf([
      { ...newLine("Imprévus", 20000, "2026-07"), catchesUnplanned: true },
    ]);
    const row = rowOf(d, "oneOff");
    expect(row?.inPlan).toBeNull();
    expect(sp(row?.plan ?? "")).toBe("Prévoir 440 € par mois");
  });

  it("an old surprises line raised from janvier (Prévoir's patch): _dès janvier_ at the new amount", () => {
    const line = {
      ...newLine("Imprévus", 44000, "2026-07"),
      catchesUnplanned: true,
    };
    // The patch keeps décembre at its old amount with an override;
    // novembre closed at it.
    const d = plannedOf([line], [override(line.id, "2026-12", 20000)], {
      [line.id]: 20000,
    });
    const row = rowOf(d, "oneOff");
    expect(row?.plan).toBeNull();
    expect(sp(row?.inPlan ?? "")).toBe(
      "440 € par mois dans ton plan dès janvier.",
    );
  });
});

describe("Prévoir", () => {
  it("draws on the plan's own margin for janvier (Plan's _Marge prévue_)", () => {
    expect(plannedMargin(state, data.bundle.nextMonth.month)).toBe(58235);
    expect(data.bundle.nextMonth.month).toBe("2027-01");
  });

  it("a new line goes in the group that holds the most spending lines, the first in plan order on a tie", () => {
    expect(prevoirGroup(state)).toBe(X.groups.courses);
  });
});
