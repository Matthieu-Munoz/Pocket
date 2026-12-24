// Clôture as locked (D14), pure: the pocket, the slips, the sharing's pots,
// the several bills' answer and _Novembre en détail_, on the lock's example
// (docs/design/prototypes/cloture-point, month-close.md § The example).
import {
  type ClosePreview,
  type DueItem,
  formatMoney,
  type Id,
  type MonthKey,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  billsAnswer,
  closeCaptions,
  closeDetailView,
  closeHeader,
  closePocketView,
  closeSlips,
  sharePots,
} from "./close-page";

const id = (s: string) => s as Id;
const NOV = "2026-11" as MonthKey;

const due = (lineId: string, planned: number, day = 10): DueItem => ({
  lineId: id(lineId),
  kind: "bill",
  month: NOV,
  dueDate: `2026-11-${String(day).padStart(2, "0")}` as DueItem["dueDate"],
  planned,
  actual: null,
  status: "due",
  automatic: false,
  transactionId: null,
});

/** Novembre: 2 580 € in, 126,40 € left once Électricité is validated at 71,20 €. */
function preview(over: Partial<ClosePreview> = {}): ClosePreview {
  return {
    month: NOV,
    range: { start: "2026-11-05", end: "2026-12-04", days: 30 },
    income: 258000,
    carriedIn: 0,
    bills: 119168,
    savings: 32917,
    spending: 39070,
    unplanned: 51205,
    unplannedCount: 6,
    leftToSpend: 15640,
    rolloverCarried: 3000,
    leftover: 12640,
    planned: { income: 258000, bills: 118848, savings: 32917, spending: 47500 },
    lines: [
      {
        lineId: id("elec"),
        kind: "bill",
        planned: 6800,
        actual: 7120,
        rolloverCarry: 0,
      },
      {
        lineId: id("courses"),
        kind: "spending",
        planned: 15000,
        actual: 15000,
        rolloverCarry: 0,
      },
      {
        lineId: id("cad"),
        kind: "spending",
        planned: 12000,
        actual: 9000,
        rolloverCarry: 3000,
      },
    ],
    unresolved: [],
    closeFirst: null,
    alreadySent: null,
    lateChange: 0,
    ...over,
  } as ClosePreview;
}

const LINES = [
  { id: id("elec"), name: "Électricité" },
  { id: id("tel"), name: "Téléphone" },
  { id: id("courses"), name: "Courses" },
  { id: id("cad"), name: "Cadeaux" },
];

describe("closeHeader", () => {
  it("says the month and its days while open, and when it was closed", () => {
    expect(closeHeader(preview(), null)).toEqual({
      title: "Clôturer novembre",
      subtitle: "Du 5 novembre au 4 décembre",
    });
    expect(closeHeader(preview(), "2026-12-05T09:00:00.000Z")).toEqual({
      title: "Novembre",
      subtitle: "Clôturé le 5 décembre",
    });
  });
});

describe("closePocketView", () => {
  it("is in pencil while a bill waits, counting it at its planned amount", () => {
    const p = closePocketView(preview({ unresolved: [due("elec", 6800)] }), {
      closed: null,
    });
    expect(p.label).toBe("Il devrait rester");
    expect(p.pencil).toBe(true);
    expect(p.amount).toBe(12640 - 6800);
    expect(p.under).toBe("sur 587,35\u00a0€ de marge prévue");
    // The bill counts in _À date fixe_.
    expect(p.bar.parts.find((x) => x.key === "fixed")?.amount).toBe(
      119168 + 6800,
    );
  });

  it("is in ink once the bills are confirmed, its parts as wide as their share", () => {
    const p = closePocketView(preview(), { closed: null });
    expect(p.label).toBe("Reste de novembre");
    expect(p.pencil).toBe(false);
    expect(p.amount).toBe(12640);
    expect(p.spoken).toBe(
      "Reste de novembre : 126 euros 40. sur 587 euros 35 de marge prévue.",
    );
    const keys = p.bar.parts.map((x) => x.key);
    expect(keys).toEqual(["fixed", "everyday", "unplanned", "savings", "left"]);
    // Money carried to the next month counts in everyday spending.
    expect(p.bar.parts[1]?.amount).toBe(39070 + 3000);
    const total = p.bar.parts.reduce((s, x) => s + x.share, 0);
    expect(total).toBeCloseTo(1, 5);
    expect(p.bar.income).toBeNull();
    expect(p.bar.spoken).toContain("sur 2580 euros de revenus");
  });

  it("names each part under it, the yellow not, a narrow part not unless Épargne", () => {
    const p = closePocketView(preview(), { closed: null });
    const captions = closeCaptions(p.bar.parts);
    expect(captions.map((c) => [c.lines.join("/"), c.hidden])).toEqual([
      ["À date fixe", false],
      ["Au fil/du mois", false],
      ["Hors/plan", false],
      ["Épargne", false],
    ]);
    expect(captions[1]?.start).toBeCloseTo(p.bar.parts[0]?.share ?? 0, 5);
    const thin = closeCaptions(p.bar.parts.map((x) => ({ ...x, share: 0.05 })));
    expect(thin.map((c) => c.hidden)).toEqual([true, true, true, false]);
  });

  it("says what was missing when the month went over, with the income marker", () => {
    const p = closePocketView(
      preview({ unplanned: 51205 + 27640, leftover: 12640 - 27640 }),
      { closed: null },
    );
    expect(p.label).toBe("Il a manqué");
    expect(p.amount).toBe(15000);
    expect(p.bar.parts.some((x) => x.key === "left")).toBe(false);
    expect(p.bar.income).toBeGreaterThan(0);
    expect(p.bar.income).toBeLessThan(1);
  });

  it("says where it went once closed: the pot and the next month's part", () => {
    const p = closePocketView(preview(), {
      closed: {
        potName: "Voyage",
        split: { pot: 12000, nextMonth: 640 },
        carry: false,
      },
    });
    expect(p.label).toBe("Reste de novembre");
    expect(p.under).toBe("Mis dans ta poche Voyage, 6,40\u00a0€ pour décembre");
    expect(
      closePocketView(preview({ leftover: 0 }), {
        closed: {
          potName: null,
          split: { pot: 0, nextMonth: 0 },
          carry: false,
        },
      }).under,
    ).toBe("Tout a servi");
    expect(
      closePocketView(preview(), {
        closed: {
          potName: null,
          split: { pot: 0, nextMonth: 12640 },
          carry: true,
        },
      }).under,
    ).toBe("Gardé pour décembre");
  });
});

describe("closeSlips", () => {
  it("asks one bill on its own slip, then the leftover", () => {
    const s = closeSlips(preview({ unresolved: [due("elec", 6800)] }), LINES);
    expect(s.map((x) => x.name)).toEqual(["Électricité", "Le reste du mois"]);
    expect(s[0]).toMatchObject({ kind: "bill" });
  });

  it("puts several bills on one slip, named by their count", () => {
    const s = closeSlips(
      preview({ unresolved: [due("elec", 6800), due("tel", 1599, 12)] }),
      LINES,
    );
    expect(s.map((x) => x.name)).toEqual(["2 à confirmer", "Le reste du mois"]);
  });

  it("names the last slip by what is left", () => {
    expect(closeSlips(preview({ leftover: -15000 }), LINES)[0]?.name).toBe(
      "Ce qui manque",
    );
    expect(closeSlips(preview({ leftover: 0 }), LINES)[0]?.name).toBe(
      "Clôturer",
    );
    // A transfer already done is taken off before the choice.
    expect(
      closeSlips(
        preview({ alreadySent: { potId: id("v"), amount: 12640 } }),
        LINES,
      )[0]?.name,
    ).toBe("Clôturer");
  });
});

describe("a purchase with no date not made", () => {
  const undone = [{ lineId: id("cad"), planned: 2500 }];
  it("is asked about after the bills", () => {
    const p = preview({ unresolved: [due("elec", 6800)], undone });
    expect(closeSlips(p, LINES).map((x) => x.key)).toEqual([
      "bill:elec",
      "undated:cad",
      "left",
    ]);
  });

  it("counts at its plan until answered, in the pocket and the detail", () => {
    const p = preview({
      undone,
      lines: [
        {
          lineId: id("cad"),
          kind: "spending",
          planned: 2500,
          actual: 0,
          rolloverCarry: 0,
        },
      ],
    });
    const d = closeDetailView(p, {
      lines: LINES,
      unplanned: [],
      unresolved: [],
      undone,
      skipped: [],
    });
    const row = d.rows.find((r) => r.key === "everyday");
    expect(row?.lines[0]).toMatchObject({
      amount: formatMoney(2500),
      planned: null,
      pencil: true,
      note: "pas encore fait",
    });
    const pocket = closePocketView(p, { closed: null });
    expect(pocket.pencil).toBe(true);
    expect(pocket.amount).toBe(Math.abs(p.leftover - 2500));
  });
});

describe("billsAnswer", () => {
  it("validates what stays ticked, at its amount, and skips the others", () => {
    const items = [due("elec", 6800), due("tel", 1599), due("net", 1349)];
    expect(
      billsAnswer(items, {
        off: new Set([id("net")]),
        amounts: { [id("elec")]: 7120 },
      }),
    ).toEqual({
      validate: [
        { lineId: "elec", month: NOV, amount: 7120 },
        { lineId: "tel", month: NOV, amount: 1599 },
      ],
      skip: [{ lineId: "net", month: NOV }],
    });
  });
});

describe("sharePots", () => {
  it("draws each pot at its level and where the share takes it", () => {
    const pots = sharePots(
      [{ id: id("v"), selected: true, after: 179360, max: 12640 }],
      [
        {
          id: id("v"),
          name: "Voyage",
          icon: "flight",
          color: "mimosa",
          balance: 167360,
          goal: 300000,
        },
      ],
    );
    expect(pots[0]).toMatchObject({
      id: "v",
      selected: true,
      amount: "1\u202f793,60\u00a0€",
      goal: "sur 3\u202f000\u00a0€",
    });
    expect(pots[0]?.view.level).toBeCloseTo(167360 / 300000, 5);
    expect(pots[0]?.view.laterLevel).toBeCloseTo(179360 / 300000, 5);
    expect(pots[0]?.spoken).toBe("Voyage, 1793 euros 60");
  });

  // The lock's `share()`: solid to the lower of now and after, light to the
  // higher; without a goal, the higher is the full pot.
  const levels = (after: number, goal: number | null) => {
    const view = sharePots(
      [{ id: id("v"), selected: after !== 100000, after, max: 50000 }],
      [
        {
          id: id("v"),
          name: "Voyage",
          icon: "flight",
          color: "mimosa",
          balance: 100000,
          goal,
        },
      ],
    )[0]?.view;
    return [view?.level, view?.laterLevel];
  };
  it.each([
    [
      "taken out, the solid level goes down, the light one stays",
      60000,
      200000,
      [0.3, 0.5],
    ],
    ["put in, the light level goes up", 150000, 200000, [0.5, 0.75]],
    ["no goal, put in", 125000, null, [0.8, 1]],
    ["no goal, taken out", 60000, null, [0.6, 1]],
    ["not chosen", 100000, 200000, [0.5, 0.5]],
    ["not chosen, no goal: full, as before", 100000, null, [1, 1]],
  ])("%s", (_, after, goal, want) => {
    expect(levels(after, goal)).toEqual(want);
  });
});

describe("closeDetailView", () => {
  it("is one sum from the income to the leftover, rows opening on their lines", () => {
    const d = closeDetailView(preview(), {
      lines: LINES.map((l) => ({ ...l, rollover: l.id === "cad" })),
      unplanned: [{ id: id("t1"), name: "Lunettes", amount: 26400 }],
      unresolved: [],
      skipped: [],
    });
    expect(d.title).toBe("Novembre en détail");
    expect(d.rows.map((r) => [r.label, r.text])).toEqual([
      ["Revenus", "+ 2 580 €"],
      ["À date fixe", "− 1 191,68 €"],
      ["Au fil du mois", "− 390,70 €"],
      ["Épargne", "− 329,17 €"],
      ["Hors plan", "− 512,05 €"],
      ["Reporté sur décembre", "− 30 €"],
    ]);
    expect(d.total).toMatchObject({
      label: "Reste de novembre",
      text: "126,40 €",
    });
    const fixed = d.rows[1]?.lines ?? [];
    // The plan in pencil beside the amount only when they differ.
    expect(fixed[0]).toMatchObject({
      name: "Électricité",
      planned: "sur 68 €",
    });
    const day = d.rows[2]?.lines ?? [];
    expect(day.find((l) => l.name === "Courses")?.planned).toBeNull();
    expect(day.find((l) => l.name === "Cadeaux")?.note).toBe(
      "30 € passent en décembre",
    );
    expect(d.rows[4]?.lines[0]).toMatchObject({ name: "Lunettes" });
    expect(d.rows[0]?.spoken).toBe("Revenus, plus 2580 euros");
  });

  it("counts a bill to confirm at its plan, in pencil, and says so", () => {
    const d = closeDetailView(
      preview({
        lines: [
          {
            lineId: id("elec"),
            kind: "bill",
            planned: 6800,
            actual: 0,
            rolloverCarry: 0,
          },
        ],
        bills: 119168 - 7120,
      }),
      {
        lines: LINES.map((l) => ({ ...l, rollover: false })),
        unplanned: [],
        unresolved: [due("elec", 6800)],
        skipped: [],
      },
    );
    const fixed = d.rows[1];
    expect(fixed?.pencil).toBe(true);
    expect(fixed?.lines[0]).toMatchObject({
      name: "Électricité",
      note: "à confirmer",
      pencil: true,
    });
  });
});
