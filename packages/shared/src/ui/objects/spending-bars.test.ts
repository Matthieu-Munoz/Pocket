// The spending lines as bars (docs/design/components/pocket-objects.md §
// Spending bar; home.md § Data and formulas).
import { describe, expect, it } from "vitest";
import type { LineProgress } from "../../api/months";
import type { IsoDate, MonthKey } from "../../domain/primitives";
import type { LineMonth } from "../../engine/line-history";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import type { HomeMonthKind } from "../home";
import {
  type BarText,
  type SpendingBarsInput,
  spendingBars,
} from "./spending-bars";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
const L = X.lines;
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;
const said = (parts: BarText | null) =>
  parts && plain(parts.map((p) => p.text).join(""));

const month = (over: Partial<LineProgress> = {}): LineProgress => ({
  lineId: L.carburant,
  month: m("2026-12"),
  planned: 8000,
  carried: 0,
  spent: 5000,
  over: 0,
  week: null,
  ...over,
});
/** Courses: 35 € a week, 22 € spent this one; 155 € this month, 64,30 € spent. */
const weekly = (
  week: { planned?: number; spent?: number; end?: string } = {},
  over: Partial<LineProgress> = {},
): LineProgress =>
  month({
    lineId: L.courses,
    planned: 15500,
    spent: 6430,
    week: {
      start: d("2026-12-07"),
      planned: 3500,
      spent: 2200,
      over: 0,
      ...week,
      end: d(week.end ?? "2026-12-13"),
    },
    ...over,
  });

function bars(
  progress: LineProgress[],
  kind: HomeMonthKind = "current",
  over: Partial<SpendingBarsInput> = {},
) {
  return spendingBars({
    kind,
    progress,
    kinds: {},
    lines: W.lines,
    groups: W.groups,
    calendar: { rules: W.rules, accounts: W.accounts },
    history: new Map(),
    unplanned: { amount: 0, count: 0 },
    unplannedRows: [],
    ...over,
  });
}
function bar(progress: LineProgress, kind: HomeMonthKind = "current") {
  const [only] = bars([progress], kind).bars;
  if (!only) throw new Error("no bar");
  const { level, over, outline, end, panel } = only;
  return {
    level,
    over,
    outline,
    end,
    planned: only.planned,
    spoken: plain(only.spoken),
    first: said(panel.sentence),
    second: said(panel.second),
    actions: panel.actions.map((a) => a.label),
  };
}

describe("a bar of the current month", () => {
  it("a monthly line: what is left over its plan", () => {
    expect(bar(month())).toEqual({
      level: 3000 / 8000,
      over: false,
      outline: false,
      end: null,
      planned: false,
      spoken: "Carburant, reste 30 euros",
      first: "Il reste 30 € sur 80 €",
      second: null,
      actions: ["Ajouter", "Opérations"],
    });
  });

  it("the amount stands out and the plan is in pencil", () => {
    const [one] = bars([month()]).bars;
    expect(one?.panel.sentence.map((p) => p.look)).toEqual([
      "text",
      "amount",
      "text",
      "planned",
    ]);
  });

  it("a weekly line: the week, then the month", () => {
    expect(bar(weekly())).toMatchObject({
      level: 1300 / 3500,
      spoken: "Courses, reste 13 euros cette semaine",
      first: "Il reste 13 € jusqu’à dimanche",
      second: "et 90,70 € jusqu’au 4 janvier",
    });
  });

  it("a weekly line whose month leaves less than its week", () => {
    expect(bar(weekly({}, { spent: 15000 }))).toMatchObject({
      level: 500 / 3500,
      spoken: "Courses, reste 5 euros jusqu’au 4 janvier",
      first: "Il reste 5 € jusqu’au 4 janvier",
      second: null,
    });
  });

  it("a week the month's end cuts still says the week, then the month", () => {
    const end = "2027-01-10";
    expect(bar(weekly({ end }, { spent: 10000 }))).toMatchObject({
      level: 1300 / 3500,
      spoken: "Courses, reste 13 euros cette semaine",
      first: "Il reste 13 € jusqu’à dimanche",
      second: "et 55 € jusqu’au 4 janvier",
    });
    // As much left for both: one sentence.
    expect(bar(weekly({ end }, { spent: 14200 }))).toMatchObject({
      spoken: "Courses, reste 13 euros jusqu’au 4 janvier",
      first: "Il reste 13 € jusqu’au 4 janvier",
      second: null,
    });
  });

  it("a week that ends with the month still says what the month leaves", () => {
    expect(bar(weekly({ end: "2027-01-04" }))).toMatchObject({
      first: "Il reste 13 € jusqu’à dimanche",
      second: "et 90,70 € jusqu’au 4 janvier",
    });
  });

  it("over for the month: no level, the word, and _Rattraper_ first", () => {
    const over = month({ lineId: L.sorties, planned: 6000, spent: 8000 });
    expect(bar(over)).toEqual({
      level: null,
      over: true,
      outline: true,
      end: "dépassé",
      planned: false,
      spoken: "Sorties, 20 euros de trop",
      first: "20 € de trop, 80 € sur 60 €",
      second: null,
      actions: ["Rattraper", "Ajouter", "Opérations"],
    });
    const [one] = bars([over]).bars;
    expect(one?.panel.actions[0]).toEqual({
      kind: "cover",
      label: "Rattraper",
      amount: 2000,
    });
  });

  it("a weekly line over its month, whatever its week", () => {
    expect(bar(weekly({ spent: 0 }, { spent: 16000 }))).toMatchObject({
      over: true,
      end: "dépassé",
      first: "5 € de trop, 160 € sur 155 €",
    });
  });

  it("over for the week only: track alone, calm, nothing to cover", () => {
    expect(bar(weekly({ spent: 4300 }, { spent: 11500 }))).toEqual({
      level: 0,
      over: false,
      outline: false,
      end: "dépassé cette semaine",
      planned: false,
      spoken: "Courses, 8 euros de trop cette semaine",
      first: "8 € de trop cette semaine",
      second: "et 40 € jusqu’au 4 janvier",
      actions: ["Ajouter", "Opérations"],
    });
  });

  it("nothing left", () => {
    expect(bar(month({ spent: 8000 }))).toMatchObject({
      level: 0,
      over: false,
      end: null,
      spoken: "Carburant, tout est dépensé",
      first: "Tout est dépensé",
    });
    expect(bar(weekly({ spent: 3500 }))).toMatchObject({
      level: 0,
      first: "Il reste 0 € jusqu’à dimanche",
      second: "et 90,70 € jusqu’au 4 janvier",
    });
  });

  it("nothing planned: no track; an outline once something is spent", () => {
    expect(bar(month({ planned: 0, spent: 0 }))).toMatchObject({
      level: null,
      over: false,
      outline: false,
      end: null,
      spoken: "Carburant, rien de prévu ce mois-ci",
      first: "Rien de prévu ce mois-ci",
    });
    expect(bar(month({ planned: 0, spent: 1500 }))).toMatchObject({
      level: null,
      over: false,
      outline: true,
      end: null,
      spoken: "Carburant, 15 euros de trop",
      first: "15 € de trop, 15 € sur 0 €",
      actions: ["Rattraper", "Ajouter", "Opérations"],
    });
  });

  it("a refund past zero is a full bar, not more", () => {
    expect(bar(month({ spent: -1000 }))).toMatchObject({
      level: 1,
      first: "Il reste 90 € sur 80 €",
    });
  });

  it("a rollover debt larger than the plan is over, without a plan to show", () => {
    expect(bar(month({ planned: -3000, spent: 0 }))).toMatchObject({
      level: null,
      over: true,
      first: "30 € de trop",
    });
  });
});

describe("a bar of another month", () => {
  it("ahead: full, in pencil, what is planned", () => {
    expect(bar(weekly({}, { spent: 0 }), "future")).toEqual({
      level: 1,
      over: false,
      outline: false,
      end: null,
      planned: true,
      spoken: "Courses, 155 euros prévus",
      first: "155 € prévus",
      second: null,
      actions: [],
    });
  });

  // _Opérations_ to fix a month before its close (owner, 23 December).
  it.each([
    ["closed", []],
    ["pastOpen", ["Opérations"]],
  ] as const)(
    "%s: its final level, the sentence; _Opérations_ until it is closed",
    (kind, actions) => {
      expect(bar(weekly({}, { planned: 15000, spent: 14130 }), kind)).toEqual({
        level: 870 / 15000,
        over: false,
        outline: false,
        end: null,
        planned: false,
        spoken: "Courses, il restait 8 euros 70",
        first: "Il restait 8,70 € sur 150 €",
        second: null,
        actions,
      });
      expect(bar(month({ spent: 9000 }), kind)).toMatchObject({
        over: true,
        end: "dépassé",
        first: "10 € de trop, 90 € sur 80 €",
        actions,
      });
    },
  );

  it("a line in its own account's month follows that month's kind", () => {
    const view = bars([weekly()], "current", {
      kinds: { [L.courses]: "future" },
    });
    expect(view.bars[0]?.planned).toBe(true);
  });

  it("an account with its own month ends on its own day", () => {
    const view = bars([weekly()], "current", {
      calendar: {
        rules: W.rules,
        accounts: W.accounts.map((a) =>
          a.id === X.accounts.carteTitresRestaurant
            ? { ...a, monthStart: [{ fromMonth: m("2026-12"), startDay: 2 }] }
            : a,
        ),
      },
    });
    expect(said(view.bars[0]?.panel.second ?? null)).toBe(
      "et 90,70 € jusqu’au 1er janvier",
    );
  });
});

describe("the list", () => {
  it("keeps the plan's order, with each group's icon and color", () => {
    const view = bars([
      month({ lineId: L.sorties, spent: 99999 }),
      month(),
      month({ lineId: L.coiffeur, spent: 0 }),
    ]);
    expect(view.bars.map((b) => b.name)).toEqual([
      "Sorties",
      "Carburant",
      "Coiffeur",
    ]);
    expect(view.bars[1]).toMatchObject({
      icon: "directions_car",
      color: "bleuet",
    });
  });

  it("a line's own icon, else its group's (D14.6)", () => {
    const lines = W.lines.map((l) =>
      l.id === L.carburant ? { ...l, icon: "local_gas_station" } : l,
    );
    const view = bars([month(), month({ lineId: L.sorties })], "current", {
      lines,
    });
    expect(view.bars[0]).toMatchObject({
      icon: "local_gas_station",
      color: "bleuet",
    });
    expect(view.bars[1]?.icon).toBe(
      W.groups.find(
        (g) => g.id === W.lines.find((l) => l.id === L.sorties)?.groupId,
      )?.icon,
    );
  });
});

describe("the months of an open bar", () => {
  const past = (...spent: number[]): LineMonth[] =>
    spent.map((amount, i) => ({
      month: m(`2026-${String(12 - spent.length + i).padStart(2, "0")}`),
      spent: amount,
      partial: false,
    }));
  const now = { month: m("2026-12"), spent: 5000, partial: true };
  const chart = (months: LineMonth[], kind: HomeMonthKind = "current") =>
    bars([month()], kind, { history: new Map([[L.carburant, months]]) }).bars[0]
      ?.panel.history ?? null;

  it("six columns, this one marked, and the usual amount to the euro", () => {
    const view = chart([...past(7500, 9200, 7000, 6800, 7200), now]);
    expect(view?.columns.map((c) => [c.label, c.amount, c.current])).toEqual([
      ["juil.", "75", false],
      ["août", "92", false],
      ["sept.", "70", false],
      ["oct.", "68", false],
      ["nov.", "72", false],
      ["déc.", "50", true],
    ]);
    expect(view?.columns[1]?.level).toBe(1);
    expect(view?.columns[5]?.level).toBeCloseTo(50 / 92);
    expect(plain(view?.usual)).toBe("D’habitude 75 € par mois");
    expect(plain(view?.spoken)).toBe(
      "juillet 75 euros, août 92 euros, septembre 70 euros, octobre 68 euros, novembre 72 euros, décembre 50 euros",
    );
  });

  it("_D’habitude_ waits for three complete months", () => {
    expect(chart([...past(7500, 9200), now])?.usual).toBeNull();
    expect(chart([...past(7500, 9200, 7000), now])?.usual).not.toBeNull();
    const [first, ...rest] = past(7500, 9200, 7000);
    if (!first) throw new Error("no month");
    expect(
      chart([{ ...first, partial: true }, ...rest, now])?.usual,
    ).toBeNull();
  });

  it("no past month known: no chart; nor in another month", () => {
    expect(chart([now])).toBeNull();
    expect(chart([...past(7500, 9200, 7000), now], "closed")).toBeNull();
  });

  it("a month refunded past zero, and months with nothing, have no height", () => {
    expect(
      chart([...past(-500, 0), { ...now, spent: 0 }])?.columns.map(
        (c) => c.level,
      ),
    ).toEqual([0, 0, 0]);
  });
});

describe("_Hors plan_", () => {
  const rows = [
    { id: X.transactions.pharmacie, name: "Pharmacie", amount: 740 },
    { id: X.transactions.quincaillerie, name: "Quincaillerie", amount: 2110 },
    { id: X.transactions.cordonnerie, name: null, amount: 1400 },
  ];
  const off = (
    unplanned: { amount: number; count: number },
    kind: HomeMonthKind = "current",
    unplannedRows: SpendingBarsInput["unplannedRows"] = rows,
  ) => bars([], kind, { unplanned, unplannedRows }).unplanned;

  it("a count at the end, the total and the expenses once open", () => {
    const view = off({ amount: 4250, count: 3 });
    expect(view).toMatchObject({
      name: "Hors plan",
      visible: true,
      end: "3 dépenses",
    });
    expect(plain(view.spoken)).toBe("Hors plan, 42 euros 50, 3 dépenses");
    expect(said(view.sentence)).toBe("42,50 € dépensés");
    expect(view.rows.map((r) => [r.name, plain(r.amount)])).toEqual([
      ["Pharmacie", "7,40 €"],
      ["Quincaillerie", "21,10 €"],
      ["Sans nom", "14 €"],
    ]);
  });

  it("hidden with nothing in it; a refund alone shows", () => {
    expect(off({ amount: 0, count: 0 }, "current", []).visible).toBe(false);
    const refund = off({ amount: -500, count: 0 }, "current", [
      { id: X.transactions.pharmacie, name: "Pharmacie", amount: -500 },
    ]);
    expect(refund).toMatchObject({ visible: true, end: "Remboursement" });
    expect(plain(refund.rows[0]?.amount)).toBe("+5 €");
  });

  it("a past month: its total, no count and no list", () => {
    const view = off({ amount: 51205, count: 6 }, "closed");
    expect(view).toMatchObject({ end: null, rows: [] });
    expect(plain(view.spoken)).toBe("Hors plan, 512 euros 05");
    expect(said(view.sentence)).toBe("512,05 € dépensés");
  });

  it("_Opérations_ this month and in a past one not closed yet", () => {
    const labels = (kind: HomeMonthKind) =>
      off({ amount: 4250, count: 3 }, kind).actions?.map((a) => a.label);
    expect(labels("current")).toEqual(["Opérations"]);
    expect(labels("pastOpen")).toEqual(["Opérations"]);
    expect(labels("closed")).toEqual([]);
    expect(labels("future")).toEqual([]);
  });

  it("not in a month ahead", () => {
    expect(off({ amount: 4250, count: 3 }, "future").visible).toBe(false);
  });
});
