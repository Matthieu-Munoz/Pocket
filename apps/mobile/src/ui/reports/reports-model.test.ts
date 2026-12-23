// Rapports' words on Android (D14.2), from the shared view model: the lock's
// sentences, amounts from cents, TalkBack from cents (D9).
import {
  formatMoney,
  type Id,
  type IsoDate,
  type MonthKey,
  NBSP,
  type RapportsView,
  type ReportMonth,
  rapportsView,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import {
  barsText,
  closeSlip,
  columnCaption,
  firstReportText,
  footText,
  monthUnplannedText,
  panelRows,
  pocketText,
  readAt,
  reportsRead,
  unplannedText,
} from "./reports-model";

const m = (k: string) => k as MonthKey;
const LINE = "01939a00-0000-7000-8000-00000000f001" as Id;

function month(key: string, over: Partial<ReportMonth> = {}): ReportMonth {
  const base = {
    month: m(key),
    status: "closed" as ReportMonth["status"],
    income: 258000,
    fixed: 118848,
    everyday: 48000,
    unplanned: 35135,
    savings: 30000,
    sentToPot: 0,
    planned: {
      income: 258000,
      fixed: 118848,
      everyday: 48000,
      savings: 30000,
      margin: 58235,
    },
    lines: [],
    purchases: [],
    lateUnplanned: 0,
    ...over,
  };
  const saved = base.savings + base.sentToPot;
  const spent = base.fixed + base.everyday + base.unplanned;
  return { ...base, saved, spent, kept: base.income - spent - saved };
}

const purchase = (id: string, name: string | null, amount: number) => ({
  transactionId: id as Id,
  name,
  date: "2026-10-10" as IsoDate,
  amount,
});

const months = [
  month("2026-07", {
    sentToPot: 14000,
    purchases: [
      purchase("a", "Pharmacie", 2100),
      purchase("t", "Tente", 15900),
    ],
  }),
  month("2026-08", { purchases: [purchase("b", "Pharmacie", 2100)] }),
  month("2026-09", {
    sentToPot: 9500,
    purchases: [purchase("c", "Pharmacie", 2100), purchase("l", null, 42900)],
  }),
  month("2026-10", {
    sentToPot: 23100,
    unplanned: 60000,
    purchases: [
      purchase("x1", "Lunettes", 26400),
      purchase("x2", "Manteau", 13990),
      purchase("x3", "Pull", 5000),
      purchase("d", "Pharmacie", 2100),
      purchase("x4", "Livre", 2000),
      purchase("x5", "Café", 300),
    ],
    lateUnplanned: 1200,
  }),
  month("2026-11", { status: "toClose" }),
  month("2026-12", { status: "current", savings: 0 }),
];

describe("pocketText", () => {
  it("names the closed months' span and says the share of the income", () => {
    const view = rapportsView(months, null);
    const t = pocketText(view, m("2026-12"));
    expect(t.label).toBe("Épargné de juillet à octobre");
    expect(t.figure).toBe(4 * 30000 + 14000 + 9500 + 23100);
    expect(t.note).toBe(
      `${formatMoney(41700)} par mois, 16${NBSP}% de tes revenus`,
    );
    expect(t.key).toBe(`dont 466${NBSP}€ de restes du mois`);
    expect(t.value).toMatch(/^tous les mois clôturés, .*épargnés$/);
  });

  it("reads one closed month: its share, ton meilleur mois, its own leftover", () => {
    const view = rapportsView(months, m("2026-10"));
    const t = pocketText(view, m("2026-12"));
    expect(t.label).toBe("Épargné en octobre");
    expect(t.note).toBe(`21${NBSP}% de tes revenus, ton meilleur mois`);
    expect(t.key).toBe(`dont 231${NBSP}€ de reste du mois`);
    expect(t.value).toMatch(/^octobre, /);
    expect(t.value).not.toContain("€");
  });

  it("reads the month in progress and a month to close without counting them", () => {
    const now = pocketText(rapportsView(months, m("2026-12")), m("2026-12"));
    expect(now.note).toBe(`En cours, 300${NBSP}€ prévus`);
    expect(now.key).toBeNull();
    const nov = pocketText(rapportsView(months, m("2026-11")), m("2026-12"));
    expect(nov.note).toBe(`Pas encore clôturé, 300${NBSP}€ prévus`);
  });
});

describe("the columns' captions", () => {
  it("are short names up to seven months, initials from eight", () => {
    expect(columnCaption(m("2026-07"), 6)).toBe("juil.");
    expect(columnCaption(m("2026-07"), 12)).toBe("J");
  });
});

describe("barsText", () => {
  it("keeps the order of the averages and speaks the amounts from cents", () => {
    const all = barsText(rapportsView(months, null));
    expect(all.map((b) => b.bar)).toEqual([
      "fixed",
      "everyday",
      "saved",
      "unplanned",
    ]);
    expect(all[0]).toMatchObject({
      name: "À date fixe",
      icon: "event_repeat",
      color: "ardoise",
      amount: formatMoney(118800),
      usual: null,
      level: 1,
    });
    expect(all[0]?.spoken).toBe("À date fixe, 1188 euros par mois");
    const oct = barsText(rapportsView(months, m("2026-10")));
    expect(oct.map((b) => b.bar)).toEqual(all.map((b) => b.bar));
    const off = oct.find((b) => b.bar === "unplanned");
    expect(off?.amount).toBe(`600${NBSP}€`);
    expect(off?.usual).toBe(`d’habitude 414${NBSP}€`);
    expect(off?.spoken).toBe("Hors plan, 600 euros, d’habitude 414 euros");
  });
});

describe("footText", () => {
  it("adds up to the income: spent, then kept for the next month", () => {
    expect(footText(rapportsView(months, m("2026-07")))).toBe(
      `${formatMoney(201983)} dépensés, ${formatMoney(12017)} gardés pour août.`,
    );
  });

  it("says a month still open so far", () => {
    expect(footText(rapportsView(months, m("2026-12")))).toMatch(
      /dépensés jusqu’ici\.$/,
    );
  });
});

describe("unplannedText", () => {
  it("rounds only once for whole-euro averages", () => {
    const source = rapportsView(months, null);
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
      const row = unplannedText(sample, {})?.habits[0];
      expect(row?.amount.replace(/\s/g, " ")).toBe(`${expected} €`);
    }
  });

  it("lists Achats ponctuels then the habits, and Prévoir's amount", () => {
    const view = rapportsView(months, null);
    const u = unplannedText(view, {});
    expect(u?.share?.bold).toMatch(/de ta marge$/);
    expect(u?.habits.map((h) => h.name)).toEqual([
      "Achats ponctuels",
      "Pharmacie",
    ]);
    const [oneOff, pharmacie] = u?.habits ?? [];
    expect(oneOff?.meta).toBe("7 en 4 mois");
    expect(oneOff?.rows[0]).toMatchObject({
      name: "Hors plan",
      when: "septembre",
    });
    expect(oneOff?.rows).toHaveLength(5);
    expect(pharmacie?.meta).toBe("4 mois sur 4");
    expect(pharmacie?.rows.map((r) => r.name)).toEqual([
      "Octobre",
      "Septembre",
      "Août",
      "Juillet",
    ]);
    expect(pharmacie?.button).toBe(`Prévoir 25${NBSP}€ par mois`);
    expect(pharmacie?.inPlan).toBeNull();
    const planned = unplannedText(view, {
      pharmacie: { lineId: LINE, amount: 2500, from: m("2027-01") },
    });
    expect(planned?.habits[1]?.inPlan).toBe(
      `25${NBSP}€ par mois dans ton plan dès janvier.`,
    );
    expect(planned?.habits[1]?.planned).toEqual({
      lineId: LINE,
      from: "2027-01",
    });
    // A one-off is an operation; a habit's month isn't one (HZ-37).
    expect(oneOff?.rows.every((r) => r.tx === r.id)).toBe(true);
    expect(pharmacie?.rows.every((r) => r.tx === null)).toBe(true);
  });

  it("a fresh visit uses scheduled habits instead of creating duplicates", () => {
    const view = rapportsView(months, null);
    const u = unplannedText(view, {
      pharmacie: { lineId: LINE, amount: 2500, from: m("2027-01") },
      oneOff: { lineId: LINE, amount: 4100, from: m("2027-02") },
    });
    expect(u?.habits.map((h) => h.button)).toEqual([null, null]);
    expect(u?.habits[0]?.inPlan).toContain("dès février");
    expect(u?.habits[1]?.inPlan).toContain("dès janvier");
    const prior = unplannedText(view, {
      pharmacie: { lineId: LINE, amount: 2000, from: null },
    });
    expect(prior?.habits[1]?.button).toBeNull();
    expect(prior?.habits[1]?.inPlan).toBeNull();
    const removed = unplannedText(view, {});
    expect(removed?.habits[1]?.inPlan).toBeNull();
    expect(removed?.habits[1]?.button).toBe(`Prévoir 25${NBSP}€ par mois`);
  });

  it("is not there while a month is read", () => {
    expect(unplannedText(rapportsView(months, m("2026-10")), {})).toBeNull();
  });
});

describe("monthUnplannedText", () => {
  it("shows the four largest, the others together and what came late", () => {
    const t = monthUnplannedText(rapportsView(months, m("2026-10")));
    expect(t?.title).toBe("Pas prévu en octobre");
    expect(t?.rows.map((r) => r.name)).toEqual([
      "Lunettes",
      "Manteau",
      "Pull",
      "Pharmacie",
      "2 autres",
    ]);
    expect(t?.rows[4]?.amount).toBe(`23${NBSP}€`);
    expect(t?.late).toBe(`Dont 12${NBSP}€ ajoutés après la clôture.`);
  });
});

describe("closeSlip and the first month", () => {
  it("names the month to close", () => {
    expect(closeSlip(rapportsView(months, null))).toEqual({
      month: "2026-11",
      title: "Novembre est à clôturer",
      detail: "Il comptera ensuite ici",
      button: "Clôturer",
    });
    expect(firstReportText(m("2026-12"))).toBe(
      "Ton premier rapport arrive quand tu clôtures décembre",
    );
  });
});

describe("readAt", () => {
  it("reads a month and comes back to all past either end", () => {
    expect(readAt(2, 6)).toBe(2);
    expect(readAt(6, 6)).toBeNull();
    expect(readAt(-1, 6)).toBeNull();
    expect(readAt(null, 6)).toBeNull();
  });
});

describe("reportsRead on the example world", () => {
  const state = stateFromWorld(exampleWorld);
  const read = reportsRead(state, "2026-12-10" as IsoDate);

  it("reads July to November closed, the line names and Prévoir's group", () => {
    if (!read) throw new Error("no read");
    const view: RapportsView = rapportsView(read.bundle.months, null);
    expect(view.span).toEqual({ from: "2026-07", to: "2026-11" });
    expect(read.groupId).not.toBeNull();
    const rows = panelRows(read, "everyday", null);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.name && r.months.length === 6)).toBe(true);
    const saved = panelRows(read, "saved", null);
    expect(saved.at(-1)?.name).toBe("Restes du mois");
    expect(panelRows(read, "unplanned", null).map((r) => r.name)).toEqual([
      "Hors plan",
    ]);
  });
});

// One rounding for Rapports' per-month figures: the shared `euroAverage`
// (whole euros), never a copy of it here.
describe("the averages", () => {
  it("round through the shared euroAverage", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of ["reports-model.ts", "ReportsUnplanned.tsx"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).not.toMatch(/Math\.round\([^)]*\/\s*100\)/);
    }
    const model = readFileSync(
      new URL("reports-model.ts", import.meta.url),
      "utf8",
    );
    expect(model).toMatch(/euroAverage\(/);
  });
});
