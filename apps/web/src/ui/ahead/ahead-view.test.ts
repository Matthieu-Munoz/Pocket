// Les mois à venir's rows and table on the example world (ahead.md § The
// example), today 10 December 2026: the margins, the shared bar scale, the
// chips and the negative month, the pot and loan rows.
import {
  type AheadResponse,
  aheadBundle,
  buildMonthInput,
  comingMonths,
  type Id,
  type IsoDate,
  type MonthKey,
  milestones,
  NARROW_NBSP,
  NBSP,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import {
  type AheadNames,
  aheadNames,
  aheadTable,
  barScale,
  comingBar,
  comingRows,
} from "./ahead-view";

const JAN = "2027-01" as MonthKey;
const world = buildMonthInput(W, "2026-12" as MonthKey);
const ahead: AheadResponse = {
  months: comingMonths(world, JAN, 12, W.today as IsoDate),
  milestones: milestones(world, JAN, 12, W.today as IsoDate),
};
const names: AheadNames = {
  pots: W.pots.map((p) => ({ id: p.id, name: p.name, icon: p.icon })),
  accounts: W.accounts
    .filter((a) => a.kind === "loan")
    .map((a) => ({ id: a.id, name: a.name })),
  lines: W.lines.map((l) => ({ id: l.id, name: l.name })),
};

describe("comingRows", () => {
  const rows = comingRows(ahead, names);

  it("twelve months from janvier 2027, titled with their year", () => {
    expect(rows).toHaveLength(12);
    expect(rows[0]?.title).toBe("Janvier 2027");
    expect(rows[11]?.title).toBe("Décembre 2027");
    expect(rows[0]?.href).toBe("/?month=2027-01");
  });

  it("the design's margins, income and planned outgoings", () => {
    expect(rows.slice(0, 7).map((r) => r.margin)).toEqual([
      58235, 59735, 55236, 58735, 58235, 58735, 78235,
    ]);
    expect(rows[0]?.income).toBe(258000);
    expect(rows[0]?.outgoings).toBe(199765);
  });

  it("one bar scale: the largest margin is the full width", () => {
    const widths = rows.map((r) => r.bar.width);
    expect(Math.max(...widths)).toBe(1);
    expect(rows[0]?.bar.width).toBeCloseTo(58235 / 78735, 5);
    expect(rows.every((r) => r.bar.zero === 0 && r.bar.start === 0)).toBe(true);
  });

  it("chips: the provision pays the insurance in juillet, Prêt étudiant ends in décembre", () => {
    expect(rows[6]?.chips).toEqual([
      {
        text: "Assurance auto payée par la provision",
        icon: expect.any(String),
      },
    ]);
    expect(rows[11]?.chips).toEqual([
      { text: "Prêt étudiant terminé", icon: "request_quote" },
    ]);
    expect(rows[0]?.chips).toEqual([]);
  });

  it("one spoken sentence per row, chips included", () => {
    expect(rows[0]?.spoken).toBe(
      "Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65.",
    );
    expect(rows[6]?.spoken).toBe(
      "Juillet 2027, marge prévue 782 euros 35, revenus 2580 euros prévus, dépenses prévues 1797 euros 65, assurance auto payée par la provision.",
    );
  });

  it("a negative month: the bar left of the zero line, the sentence under it", () => {
    const months = ahead.months
      .slice(0, 2)
      .map((m, i) => (i === 1 ? { ...m, margin: -12000 } : m));
    const [, neg] = comingRows(
      {
        months,
        milestones: [
          {
            month: months[1]?.month as MonthKey,
            kind: "overPlanned",
            potId: null,
            accountId: null,
            lineId: null,
            amount: -12000,
          },
        ],
      },
      names,
    );
    expect(neg?.bar.zero).toBeCloseTo(12000 / (12000 + 58235), 5);
    expect(neg?.bar.start).toBe(0);
    expect(neg?.notes).toEqual([`Le plan dépasse les revenus de 120${NBSP}€.`]);
    expect(neg?.spoken).toContain("marge prévue moins 120 euros");
    expect(neg?.spoken.endsWith("le plan dépasse les revenus de 120 €.")).toBe(
      false,
    );
  });

  it("more than three chips become +n", () => {
    const chip = (potId: Id) => ({
      month: JAN,
      kind: "potTarget" as const,
      potId,
      accountId: null,
      lineId: null,
      amount: 100000,
    });
    const pots = [X.pots.voyage, X.pots.epargneGenerale, X.pots.provision];
    const [row] = comingRows(
      {
        months: ahead.months.slice(0, 1),
        milestones: [...pots, X.pots.voyage].map(chip),
      },
      names,
    );
    expect(row?.chips).toHaveLength(3);
    expect(row?.more).toBe("+1");
  });
});

describe("barScale and comingBar", () => {
  it("no month: an empty bar", () => {
    expect(comingBar(0, barScale([]))).toEqual({ zero: 0, start: 0, width: 0 });
  });
  it("a positive bar starts at the zero line", () => {
    expect(comingBar(100, barScale([100, -100]))).toEqual({
      zero: 0.5,
      start: 0.5,
      width: 0.5,
    });
  });
});

describe("aheadTable", () => {
  const { columns, sections } = aheadTable(ahead, names);
  const row = (key: string) =>
    sections.flatMap((s) => s.rows).find((r) => r.key === key);

  it("months across, each opening Plan for that month", () => {
    expect(columns.map((c) => c.label).slice(0, 3)).toEqual([
      "janv.",
      "févr.",
      "mars",
    ]);
    expect(columns[2]?.href).toBe("/plan?month=2027-03");
    expect(columns[6]?.notes).toEqual([
      "Assurance auto payée par la provision",
    ]);
  });

  it("figures rounded to the euro, the exact amount beside", () => {
    expect(row("margin")?.cells[0]).toEqual({
      text: "582",
      exact: `582,35${NBSP}€`,
    });
    expect(row("income")?.cells[0]?.text).toBe(`2${NARROW_NBSP}580`);
  });

  it("Poches and Prêts with their anchors; Voyage 1 820 → 2 820 in juin", () => {
    expect(sections.map((s) => s.title)).toEqual([null, "Poches", "Prêts"]);
    const voyage = row(`pot-${X.pots.voyage}`);
    expect(voyage?.anchor).toBe(`pot-${X.pots.voyage}`);
    expect(voyage?.cells.slice(0, 6).map((c) => c.text)).toEqual(
      ["1 820", "2 020", "2 220", "2 420", "2 620", "2 820"].map((t) =>
        t.replace(" ", NARROW_NBSP),
      ),
    );
    expect(row(`pot-${X.pots.provision}`)?.cells[6]?.exact).toBe(
      `0,04${NBSP}€`,
    );
  });

  it("Prêt étudiant shows 0 in décembre 2027", () => {
    const loan = row(`loan-${X.accounts.pretEtudiant}`);
    expect(loan?.cells[0]?.text).toBe(`1${NARROW_NBSP}045`);
    expect(loan?.cells[11]?.text).toBe("0");
  });
});

describe("À venir on the browser's store (local-first plan, Task WM1)", () => {
  const bundle = aheadBundle(stateFromWorld(W), {
    today: "2026-12-10" as IsoDate,
  });

  it("names the pots with their icon, the loans and the lines", () => {
    if (!bundle) throw new Error("no ahead bundle");
    const names = aheadNames(bundle.input);
    expect(names.pots.map((p) => p.name)).toEqual(W.pots.map((p) => p.name));
    expect(names.pots[0]).toHaveProperty("icon");
    expect(names.accounts.map((a) => a.id)).toEqual(
      W.accounts.filter((a) => a.kind === "loan").map((a) => a.id),
    );
    expect(names.accounts.map((a) => a.id)).toContain(X.accounts.pretEtudiant);
    expect(names.lines).toHaveLength(bundle.input.lines.length);
  });

  it("gives the same rows as the server's months (janvier's margin first)", () => {
    if (!bundle) throw new Error("no ahead bundle");
    const rows = comingRows(bundle.ahead, aheadNames(bundle.input));
    expect(rows).toHaveLength(12);
    expect(rows[0]?.month).toBe(JAN);
    expect(rows).toEqual(comingRows(ahead, aheadNames(bundle.input)));
  });
});
