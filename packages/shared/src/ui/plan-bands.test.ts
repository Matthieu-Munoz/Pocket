// Plan's bands and the lines not due (lane shared-views, audit round Task
// SV1). Values from plan.md § Android layout notes, § Data, § Accessibility
// and the audit round's seed figures (example world, Thursday 10 December
// 2026): Revenus prévus 2 580 €, Dépenses prévues 2 027,65 € = Dépenses à date fixe
// 1 188,48 + Épargne 329,17 + Dépenses au fil du mois 510.
import { describe, expect, it } from "vitest";
import type { Group } from "../domain/groups";
import { LINE_KINDS, type Line } from "../domain/lines";
import type { Id, MonthKey } from "../domain/primitives";
import { planFor, planSummary } from "../engine/schedule";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  notDueAmountText,
  notDueLines,
  PLAN_BAND_ORDER,
  PLAN_BAND_TITLES,
  planBands,
  planReceiptLabel,
  spokenBandLabel,
} from "./plan-bands";

const NB = " "; // before €
const m = (s: string) => s as MonthKey;
const DEC = m("2026-12");
const G = X.groups;
const L = X.lines;
const input = buildMonthInput(W, DEC);
const planned = planFor(DEC, input);
const summary = planSummary(planned);

const lineOf = (id: Id): Line => {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return found;
};
const groupOf = (id: Id): Group => {
  const found = W.groups.find((g) => g.id === id);
  if (!found) throw new Error(`no group ${id}`);
  return found;
};

const bands = planBands({
  groups: input.groups,
  lines: input.lines,
  planned,
});
const subtotal = (kind: string) =>
  bands.find((b) => b.kind === kind)?.subtotal ?? 0;

describe("planBands, décembre on the example world", () => {
  it("four bands in Plan's order (AP-06): Revenus, Dépenses à date fixe, Dépenses au fil du mois, Épargne", () => {
    expect(PLAN_BAND_ORDER).toBe(LINE_KINDS);
    expect(bands.map((b) => b.kind)).toEqual([
      "income",
      "bill",
      "spending",
      "savings",
    ]);
    expect(bands.map((b) => PLAN_BAND_TITLES[b.kind])).toEqual([
      "Revenus",
      "Dépenses à date fixe",
      "Dépenses au fil du mois",
      "Épargne",
    ]);
  });

  it("pins the four subtotals from planSummary's rule", () => {
    expect(subtotal("income")).toBe(258000);
    // Logement 848 + Abonnements 29,48 + Prêts 311; Assurance auto (pot-paid) out.
    expect(subtotal("bill")).toBe(118848);
    // Voyage 200 + Épargne générale 100 + Provision assurance auto 29,17.
    expect(subtotal("savings")).toBe(32917);
    // Courses 155 + Carburant 80 + Sorties 60 + Coiffeur 25 + Animaux 40 + Cadeaux 150.
    expect(subtotal("spending")).toBe(51000);
  });

  it("the bands add up to the receipt", () => {
    expect(summary).toEqual({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
    expect(subtotal("income")).toBe(summary.income);
    expect(subtotal("bill") + subtotal("savings") + subtotal("spending")).toBe(
      summary.expenses,
    );
    expect(summary.expenses).toBe(202765);
  });

  it("each group sits in the band of its first line, in the owner's order", () => {
    const groupsOf = (kind: string) =>
      bands.find((b) => b.kind === kind)?.groupIds ?? [];
    expect(groupsOf("income")).toEqual([G.revenus]);
    // Transport's first line (sortOrder 0) is Assurance auto, a bill paid
    // from a pot: it doesn't choose the band, Carburant does, whatever month
    // is shown (Decisions, the bands, as refined between waves A and B).
    expect(groupsOf("bill")).toEqual([G.logement, G.abonnements, G.prets]);
    expect(groupsOf("savings")).toEqual([G.epargne]);
    expect(groupsOf("spending")).toEqual([
      G.courses,
      G.transport,
      G.sorties,
      G.sante,
      G.animaux,
      G.cadeaux,
    ]);
    // Every group once.
    expect(bands.flatMap((b) => b.groupIds).sort()).toEqual(
      input.groups.map((g) => g.id).sort(),
    );
  });

  it("the band's spoken label and the receipt's", () => {
    const bill = bands.find((b) => b.kind === "bill");
    if (!bill) throw new Error("no Dépenses à date fixe band");
    expect(spokenBandLabel(bill)).toBe(
      "Dépenses à date fixe, 1188 euros 48 prévus.",
    );
    expect(planReceiptLabel(summary)).toBe(
      "Revenus prévus 2580 euros, dépenses prévues 2027 euros 65, marge prévue 552 euros 35.",
    );
  });
});

describe("planBands, other worlds", () => {
  const stamp = "2026-07-05T19:00:00.000Z";
  const mixte: Group = {
    ...groupOf(G.sorties),
    id: "01939a00-0000-7000-8000-0c0000000001" as Id,
    name: "Mixte",
    sortOrder: 11,
  };
  const vide: Group = {
    ...groupOf(G.sorties),
    id: "01939a00-0000-7000-8000-0c0000000002" as Id,
    name: "Vide",
    sortOrder: 12,
  };
  const weekend: Line = {
    ...lineOf(L.sorties),
    id: "01939a00-0000-7000-8000-0c0000000011" as Id,
    groupId: mixte.id,
    name: "Week-ends",
    amount: 5000,
    sortOrder: 0,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const tirelire: Line = {
    ...lineOf(L.epargneGenerale),
    id: "01939a00-0000-7000-8000-0c0000000012" as Id,
    groupId: mixte.id,
    name: "Tirelire",
    amount: 2500,
    sortOrder: 1,
  };
  const ctx = {
    ...input,
    groups: [...input.groups, mixte, vide],
    lines: [...input.lines, weekend, tirelire],
  };
  const p = planFor(DEC, ctx);
  const s = planSummary(p);
  const b = planBands({ groups: ctx.groups, lines: ctx.lines, planned: p });
  const band = (kind: string) => b.find((x) => x.kind === kind);

  it("a mixed-kind group sits with its first line; each line counts in its own kind", () => {
    expect(band("spending")?.groupIds).toContain(mixte.id);
    expect(band("savings")?.groupIds).not.toContain(mixte.id);
    expect(band("spending")?.subtotal).toBe(51000 + 5000);
    expect(band("savings")?.subtotal).toBe(32917 + 2500);
    expect(
      (band("bill")?.subtotal ?? 0) +
        (band("savings")?.subtotal ?? 0) +
        (band("spending")?.subtotal ?? 0),
    ).toBe(s.expenses);
  });

  it("a group with no line yet sits in Dépenses au fil du mois, last as the owner ordered it", () => {
    expect(band("spending")?.groupIds.at(-1)).toBe(vide.id);
  });

  it("an archived line doesn't decide its group's band", () => {
    const archived = { ...weekend, archivedAt: "2026-08-01T10:00:00.000Z" };
    const lines = [...input.lines, archived, tirelire];
    const pp = planFor(DEC, { ...ctx, lines });
    const bb = planBands({ groups: ctx.groups, lines, planned: pp });
    expect(bb.find((x) => x.kind === "savings")?.groupIds).toContain(mixte.id);
  });

  it("an archived group keeps the band its lines gave it, in its archive month (P20)", () => {
    const at = "2026-12-08T10:00:00.000Z";
    const abonnements = { ...groupOf(G.abonnements), archivedAt: at };
    const groups = input.groups.map((g) =>
      g.id === abonnements.id ? abonnements : g,
    );
    const lines = input.lines.map((l) =>
      l.groupId === abonnements.id ? { ...l, archivedAt: at } : l,
    );
    const bb = planBands({ groups, lines, planned });
    expect(bb.find((x) => x.kind === "bill")?.groupIds).toContain(
      abonnements.id,
    );
    expect(bb.find((x) => x.kind === "spending")?.groupIds).not.toContain(
      abonnements.id,
    );
  });

  it("a line archived before its group doesn't choose the band: archiving the group never moves it (P20)", () => {
    const base = input.lines.filter((l) => l.groupId === G.abonnements);
    const [first, second] = base;
    if (!first || !second) throw new Error("Abonnements holds two lines");
    const older: Line = {
      ...first,
      kind: "spending",
      paidFromPotId: null,
      sortOrder: 0,
      archivedAt: "2026-06-01T10:00:00.000Z",
    };
    const bill: Line = { ...second, sortOrder: 1 };
    const group = groupOf(G.abonnements);
    const kindsOf = (g: Group, lines: Line[]) =>
      planBands({ groups: [g], lines, planned: [] }).map((b) => b.kind);
    const at = "2026-12-08T10:00:00.000Z";
    const archived = { ...group, archivedAt: at };
    expect(kindsOf(group, [older, bill])).toEqual(["bill"]);
    expect(kindsOf(archived, [older, { ...bill, archivedAt: at }])).toEqual([
      "bill",
    ]);
    // Every line archived before the group: spending, as before its archive.
    const olderBill = { ...bill, archivedAt: "2026-06-01T10:00:00.000Z" };
    expect(kindsOf(group, [olderBill])).toEqual(["spending"]);
    expect(kindsOf(archived, [olderBill])).toEqual(["spending"]);
  });

  it("a bill paid from a pot stays out of Dépenses à date fixe (juillet 2027, Assurance auto)", () => {
    const jul = m("2027-07");
    const julInput = buildMonthInput(W, jul);
    const pj = planFor(jul, julInput);
    const assurance = pj.find((x) => x.line.id === L.assuranceAuto);
    expect(assurance?.planned).toBe(35000);
    const bj = planBands({
      groups: julInput.groups,
      lines: julInput.lines,
      planned: pj,
    });
    const sj = planSummary(pj);
    const bills = pj
      .filter((x) => x.line.kind === "bill" && x.line.paidFromPotId === null)
      .reduce((sum, x) => sum + x.planned + x.carried, 0);
    expect(bj.find((x) => x.kind === "bill")?.subtotal).toBe(bills);
    expect(
      bj
        .filter((x) => x.kind !== "income")
        .reduce((sum, x) => sum + x.subtotal, 0),
    ).toBe(sj.expenses);
    expect(bj.find((x) => x.kind === "income")?.subtotal).toBe(sj.income);
  });

  it("a band with no group and nothing planned is left out", () => {
    const only = input.groups.filter((g) => g.id === G.revenus);
    const lines = input.lines.filter((l) => l.groupId === G.revenus);
    const pp = planFor(DEC, { ...input, groups: only, lines });
    expect(
      planBands({ groups: only, lines, planned: pp }).map((x) => x.kind),
    ).toEqual(["income"]);
  });

  it("a kind planned only inside another band's group keeps its subtotal, so the bands still add up", () => {
    const groups = [mixte];
    const lines = [weekend, tirelire];
    const pp = planFor(DEC, { ...input, groups, lines });
    const bb = planBands({ groups, lines, planned: pp });
    expect(bb).toEqual([
      { kind: "spending", subtotal: 5000, groupIds: [mixte.id] },
      { kind: "savings", subtotal: 2500, groupIds: [] },
    ]);
  });
});

describe("notDueLines (S3)", () => {
  const notDue = notDueLines(input.lines, DEC, input);

  it("Assurance auto (juillet) and Stockage en ligne (mars) stay listed, with their month and amount", () => {
    expect(notDue).toEqual([
      { lineId: L.assuranceAuto, amount: 35000, dueMonth: m("2027-07") },
      { lineId: L.stockageEnLigne, amount: 2999, dueMonth: m("2027-03") },
    ]);
  });

  it("they count nowhere: not in planFor, so in no group and no band", () => {
    const ids = new Set(planned.map((x) => x.line.id));
    for (const n of notDue) expect(ids.has(n.lineId)).toBe(false);
    // Abonnements stays 29,48 €.
    const abonnements = planned
      .filter((x) => x.line.groupId === G.abonnements)
      .reduce((sum, x) => sum + x.planned + x.carried, 0);
    expect(abonnements).toBe(2948);
  });

  it("not in the month it falls in, nor once ended, archived or not yet started", () => {
    expect(
      notDueLines(input.lines, m("2027-03"), buildMonthInput(W, m("2027-03"))),
    ).not.toContainEqual(
      expect.objectContaining({ lineId: L.stockageEnLigne }),
    );
    const stockage = lineOf(L.stockageEnLigne);
    const variants: Line[] = [
      { ...stockage, endMonth: m("2027-02") },
      { ...stockage, archivedAt: "2026-11-20T10:00:00.000Z" },
      { ...stockage, startMonth: m("2027-01"), anchorMonth: m("2027-03") },
      { ...stockage, frequency: "every6" },
    ];
    for (const v of variants) {
      expect(notDueLines([v], DEC, input)).toEqual([]);
    }
  });

  it("a yearly line due in a month its account's change cut short is planned there, then listed for next year", () => {
    const stockage: Line = {
      ...lineOf(L.stockageEnLigne),
      dueDay: 3,
      anchorMonth: DEC,
      startMonth: DEC,
    };
    const jan = m("2027-01");
    // 5 until décembre, then 2: décembre ends on 1 January.
    const own = {
      ...input,
      accounts: input.accounts.map((a) =>
        a.id === stockage.defaultAccountId
          ? { ...a, monthStart: [{ fromMonth: jan, startDay: 2 }] }
          : a,
      ),
    };
    expect(stockage.defaultAccountId).not.toBeNull();
    expect(notDueLines([stockage], DEC, own)).toEqual([]);
    expect(notDueLines([stockage], jan, own)).toEqual([
      { lineId: stockage.id, amount: 2999, dueMonth: m("2027-12") },
    ]);
  });

  it("the row's amount slot: _29,99 € · en mars_", () => {
    expect(notDueAmountText(2999, m("2027-03"))).toBe(`29,99${NB}€ · en mars`);
    expect(notDueAmountText(35000, m("2027-07"))).toBe(
      `350${NB}€ · en juillet`,
    );
  });
});

// Between waves A and B (orchestrator): a bill paid from a pot never counts in
// _Dépenses à date fixe_ (planSummary), so it doesn't choose its group's band either.
// Transport's first line is Assurance auto (pot-paid, yearly), so Transport is
// banded by Carburant: _Dépenses au fil du mois_, as plan.md draws it. Assurance
// auto is not due in décembre and still a row, so Transport has two rows.
describe("Transport in décembre on the seed", () => {
  const notDue = notDueLines(input.lines, DEC, input);
  const rowsOf = (groupId: Id) => [
    ...planned.filter((p) => p.line.groupId === groupId).map((p) => p.line.id),
    ...notDue
      .filter((n) => lineOf(n.lineId).groupId === groupId)
      .map((n) => n.lineId),
  ];

  it("sits in Dépenses au fil du mois: a pot-paid bill doesn't choose the band", () => {
    expect(bands.find((b) => b.kind === "spending")?.groupIds).toContain(
      G.transport,
    );
    expect(bands.find((b) => b.kind === "bill")?.groupIds).not.toContain(
      G.transport,
    );
  });

  it("has two rows: Carburant due, Assurance auto listed not due", () => {
    expect(rowsOf(G.transport)).toEqual([L.carburant, L.assuranceAuto]);
  });

  it("its 80 € counts in Dépenses au fil du mois' subtotal, not in Dépenses à date fixe'", () => {
    const carburant = planned.find((p) => p.line.id === L.carburant);
    expect(carburant?.planned).toBe(8000);
    expect(carburant?.line.kind).toBe("spending");
    // Dépenses à date fixe = Logement 848 + Abonnements 29,48 + Prêts 311, no Transport.
    expect(subtotal("bill")).toBe(84800 + 2948 + 31100);
  });

  it("5 of the 11 groups have one row; Transport isn't one", () => {
    // Courses, Sorties, Santé, Animaux, Cadeaux (Transport has a not-due row).
    const oneRow = input.groups.filter((g) => rowsOf(g.id).length === 1);
    expect(input.groups).toHaveLength(11);
    expect(oneRow.map((g) => g.id)).toEqual([
      G.courses,
      G.sorties,
      G.sante,
      G.animaux,
      G.cadeaux,
    ]);
  });
});
