// The month close on Android, pure (month-close.md § Android layout, § Closed
// month summary, § States; Phase 5 plan, Task MC1): which state the route
// shows, the steps, step 2's lines, step 3's leftover and its choice, the
// closed summary and its reopen item. On the example world, today 10
// December 2026 (juillet to novembre closed; novembre sent 126,40 € to
// Voyage, then a 12 € late change).
import {
  automaticToLog,
  type Cents,
  type ClosePreview,
  closePreview,
  formatMoney,
  type Id,
  type MonthClose,
  type MonthSnapshot,
  type Transaction,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { monthInputFor } from "@/data/month-input";
import { bootstrapFixture, date, ids, month } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import {
  amountsInWords,
  closedSummaryView,
  closeLinesView,
  closeRequest,
  closeScreenState,
  closeSteps,
  closeTitle,
  coverNote,
  leftoverView,
  moreActionsLabel,
  openSkipped,
  potAfterText,
  reopenTitle,
  spentSpoken,
  stepLinesView,
  stepSpoken,
  stepText,
} from "./close-model";

const TODAY = date("2026-12-10");
const NOV = month("2026-11");
const OCT = month("2026-10");
const DEC = month("2026-12");
/** French spaces as plain ones, to compare. */
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

const seed = () => bootstrapFixture() as LocalData;

/** The seed with novembre reopened: its carries gone, its done transfer kept. */
function reopened(): LocalData {
  const b = seed();
  b.closes = b.closes.map((c) =>
    c.month === NOV ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" } : c,
  );
  b.carried = b.carried.filter((c) => c.fromMonth !== NOV);
  return b;
}

const novClose = (): MonthClose => {
  const c = seed().closes.find((x) => x.month === NOV);
  if (!c) throw new Error("no novembre close");
  return c;
};

const nameOf = (id: Id) => seed().lines.find((l) => l.id === id)?.name;

describe("closeScreenState: which state the route shows", () => {
  it("a closed month: the read-only summary", () => {
    const state = closeScreenState(seed(), NOV, TODAY);
    expect(state.kind).toBe("closed");
  });

  it("the current month: _Décembre se termine le 4 janvier._, no close action", () => {
    expect(closeScreenState(seed(), DEC, TODAY)).toEqual({
      kind: "notOver",
      text: "Décembre se termine le 4 janvier.",
    });
    expect(closeScreenState(seed(), month("2027-02"), TODAY).kind).toBe(
      "notOver",
    );
  });

  it("an earlier month open: _Clôture d’abord octobre._ with _Clôturer octobre_", () => {
    const b = reopened();
    b.closes = b.closes.map((c) =>
      c.month === OCT ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" } : c,
    );
    expect(closeScreenState(b, NOV, TODAY)).toEqual({
      kind: "closeFirst",
      month: OCT,
      text: "Clôture d’abord octobre.",
      button: "Clôturer octobre",
    });
  });

  it("an open past month: the steps, from local data (offline as online)", () => {
    const state = closeScreenState(reopened(), NOV, TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    expect(state.preview.month).toBe(NOV);
    expect(state.firstMonth).toBe(false);
  });

  it("a month before the first one, or not a month: not found; no data yet: loading", () => {
    expect(closeScreenState(seed(), month("2026-06"), TODAY).kind).toBe(
      "notFound",
    );
    expect(closeScreenState(seed(), "novembre", TODAY).kind).toBe("notFound");
    expect(closeScreenState(null, NOV, TODAY).kind).toBe("loading");
  });

  it("the first month says it includes what happened before Pocket", () => {
    const b = seed();
    b.closes = b.closes.map((c) =>
      c.month === month("2026-07")
        ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" }
        : c,
    );
    const state = closeScreenState(b, month("2026-07"), TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    expect(state.firstMonth).toBe(true);
  });
});

describe("the steps", () => {
  it("three with due items, two without; the indicator and its spoken form", () => {
    expect(closeSteps(true)).toEqual(["due", "lines", "leftover"]);
    expect(closeSteps(false)).toEqual(["lines", "leftover"]);
    expect(closeTitle(NOV)).toBe("Clôture de novembre");
    expect(plain(reopenTitle(NOV))).toBe("Rouvrir novembre ?");
    expect(stepText(0, 3)).toBe("Étape 1 sur 3");
    expect(stepText(0, 2)).toBe("Étape 1 sur 2");
    expect(plain(stepSpoken(1, 3, "lines"))).toBe("Étape 2 sur 3 : Lignes");
    expect(plain(stepSpoken(0, 3, "due"))).toBe(
      "Étape 1 sur 3 : Toujours à valider",
    );
  });
});

describe("closeLinesView (step 2 and the summary)", () => {
  const view = () =>
    closeLinesView(novClose().snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    });

  it("the range, then the kinds in plan order with real (ink) sur planned (pencil)", () => {
    const v = view();
    expect(plain(v.range)).toBe("5 nov. → 4 déc.");
    expect(v.sections.map((s) => s.title)).toEqual([
      "Revenus",
      "Dépenses à date fixe",
      "Dépenses au fil du mois",
      "Épargne",
    ]);
    const [income, bills, spending, savings] = v.sections;
    expect(plain(income?.real)).toBe("2 580,00 €");
    expect(plain(income?.planned)).toBe("2 580 €");
    expect(plain(bills?.real)).toBe("1 191,68 €");
    expect(plain(spending?.real)).toBe("390,70 €");
    expect(plain(spending?.planned)).toBe("475 €");
    expect(plain(savings?.real)).toBe("329,17 €");
    expect(plain(v.unplanned.real)).toBe("512,05 €");
    expect(v.unplanned.count).toBe("6 dépenses");
    expect(v.note).toBeNull();
  });

  it("differences in words; spending and rollover lines always shown, bills and savings equal to plan collapsed", () => {
    const v = view();
    const rows = v.sections.flatMap((s) => s.rows);
    const row = (name: string) => rows.find((r) => r.name === name);
    expect(plain(row("Électricité")?.real)).toBe("71,20 €");
    expect(plain(row("Électricité")?.planned)).toBe("prévu 68 €");
    expect(plain(row("Électricité")?.difference)).toBe(
      "3,20 € de plus que prévu",
    );
    expect(row("Électricité")?.collapsed).toBe(false);
    expect(plain(row("Courses")?.difference)).toBe("8,70 € de moins que prévu");
    expect(plain(row("Carburant")?.difference)).toBe("8 € de moins que prévu");
    expect(row("Coiffeur")?.difference).toBe("Rien dépensé");
    expect(plain(row("Coiffeur")?.real)).toBe("0,00 €");
    expect(plain(row("Cadeaux")?.difference)).toBe(
      "30 € reportés sur décembre",
    );
    expect(row("Cadeaux")?.carry).toBe(true);
    expect(row("Loyer")?.collapsed).toBe(true);
    expect(row("Loyer")?.difference).toBe("Comme prévu");
    expect(row("Courses")?.collapsed).toBe(false);
    expect(v.hidden).toBe(rows.filter((r) => r.collapsed).length);
    expect(v.hidden).toBeGreaterThan(0);
    expect(plain(row("Courses")?.spoken)).toBe(
      "Courses, 141 euros 30 dépensés, 150 euros prévus, 8 euros 70 de moins que prévu.",
    );
    expect(plain(row("Cadeaux")?.spoken)).toBe(
      "Cadeaux, 90 euros dépensés, 120 euros prévus, 30 euros reportés sur décembre.",
    );
  });

  it("says what a line spent with the participle agreeing: rien dépensé, 1 euro dépensé, 2 euros dépensés", () => {
    expect(spentSpoken(0)).toBe("rien dépensé");
    expect(plain(spentSpoken(100))).toBe("1 euro dépensé");
    expect(plain(spentSpoken(1))).toBe("1 centime dépensé");
    expect(plain(spentSpoken(50))).toBe("50 centimes dépensés");
    expect(plain(spentSpoken(150))).toBe("1 euro 50 dépensés");
    expect(plain(spentSpoken(200))).toBe("2 euros dépensés");
    expect(plain(spentSpoken(14130))).toBe("141 euros 30 dépensés");
  });

  it("a line with nothing spent says _rien dépensé_ once, never _0 euro dépensés_", () => {
    const rows = view().sections.flatMap((s) => s.rows);
    const coiffeur = rows.find((r) => r.name === "Coiffeur");
    expect(plain(coiffeur?.spoken)).toMatch(
      /^Coiffeur, rien dépensé, \d+ euros prévus\.$/,
    );
    expect(plain(coiffeur?.spoken)).not.toContain("0 euro");
  });

  it("lines neither planned nor spent in the month don't show; the first month carries its note", () => {
    const snapshot: MonthSnapshot = {
      ...novClose().snapshot,
      lines: novClose().snapshot.lines.map((l) =>
        l.lineId === ids.lines.coiffeur ? { ...l, planned: 0, actual: 0 } : l,
      ),
    };
    const v = closeLinesView(snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: true,
    });
    const names = v.sections.flatMap((s) => s.rows.map((r) => r.name));
    expect(names).not.toContain(nameOf(ids.lines.coiffeur));
    expect(v.note).toBe("Inclut ce qui s’est passé avant Pocket.");
  });

  it("an overspent rollover: _en moins sur_, one hors plan expense in the singular", () => {
    const snapshot: MonthSnapshot = {
      ...novClose().snapshot,
      unplannedCount: 1,
      lines: novClose().snapshot.lines.map((l) =>
        l.lineId === ids.lines.cadeaux
          ? { ...l, actual: 13250, rolloverCarry: -1250 }
          : l,
      ),
    };
    const v = closeLinesView(snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    });
    const cadeaux = v.sections
      .flatMap((s) => s.rows)
      .find((r) => r.name === "Cadeaux");
    expect(plain(cadeaux?.difference)).toBe("12,50 € en moins sur décembre");
    expect(plain(cadeaux?.overTag)).toBe("+12,50 €");
    expect(v.unplanned.count).toBe("1 dépense");
  });

  it("a month with no hors plan expense says _0 dépense_ (0 is singular, 09-content § Numbers)", () => {
    const v = closeLinesView(
      { ...novClose().snapshot, unplannedCount: 0 },
      { lines: seed().lines, groups: seed().groups, firstMonth: false },
    );
    expect(v.unplanned.count).toBe("0 dépense");
  });

  it("a line over its plan carries Home's `+20 €` tag after _prévu_ (round 2, item 7); the tag isn't spoken", () => {
    const snapshot: MonthSnapshot = {
      ...novClose().snapshot,
      lines: novClose().snapshot.lines.map((l) =>
        l.lineId === ids.lines.sorties ? { ...l, actual: 8000 } : l,
      ),
    };
    const rows = closeLinesView(snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    }).sections.flatMap((s) => s.rows);
    const row = (name: string) => rows.find((r) => r.name === name);
    expect(plain(row("Sorties")?.overTag)).toBe("+20 €");
    expect(plain(row("Sorties")?.difference)).toBe("20 € de plus que prévu");
    expect(row("Sorties")?.over).toBe(true);
    expect(plain(row("Sorties")?.spoken)).not.toContain("+");
    expect(plain(row("Électricité")?.overTag)).toBe("+3,20 €");
    expect(row("Courses")?.overTag).toBeNull();
    expect(row("Courses")?.over).toBe(false);
    expect(row("Loyer")?.overTag).toBeNull();
  });
});

/** Novembre's preview with the given leftover and nothing sent yet. */
function previewWith(
  leftover: number,
  alreadySent: ClosePreview["alreadySent"] = null,
) {
  const b = reopened();
  const input = monthInputFor(b, NOV, TODAY);
  if (!input) throw new Error("no input");
  const base = closePreview(input, []);
  return {
    ...base,
    ...novClose().snapshot,
    unresolved: [],
    closeFirst: null,
    alreadySent,
    lateChange: 0,
    leftover,
  } satisfies ClosePreview;
}

const pots = () => seed().pots;

// Audit round, Task MM1: Hors plan reads like the kinds, the table ends with
// its equation and the items skipped at close stay as rows of their kind
// (month-close.md § Step 2; audit C3). Figures from the round's Review Focus 2.
describe("closeLinesView: Hors plan, the equation, the skipped rows (C3)", () => {
  const novView = () =>
    closeLinesView(novClose().snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    });

  it("Hors plan has the kinds' anatomy: its real total, _rien de prévu_ in pencil, its count", () => {
    const { unplanned } = novView();
    expect(plain(unplanned.real)).toBe("512,05 €");
    expect(unplanned.planned).toBe("rien de prévu");
    expect(unplanned.count).toBe("6 dépenses");
    expect(plain(unplanned.spoken)).toBe(
      "Hors plan, 512 euros 05 dépensés, rien de prévu, 6 dépenses.",
    );
  });

  it("novembre: 2 580 − 1 191,68 − 390,70 − 329,17 − 512,05 − 30 = 126,40 €, read as a list", () => {
    const { equation } = novView();
    expect(
      equation.terms.map((t) => [t.label, t.sign, plain(t.amount)]),
    ).toEqual([
      ["Revenus", null, "2 580,00 €"],
      ["Dépenses à date fixe", "−", "1 191,68 €"],
      ["Dépenses au fil du mois", "−", "390,70 €"],
      ["Épargne", "−", "329,17 €"],
      ["Hors plan", "−", "512,05 €"],
      ["Reporté sur décembre", "−", "30,00 €"],
    ]);
    expect(equation.label).toBe("Reste du mois");
    expect(plain(equation.result)).toBe("126,40 €");
    expect(plain(equation.spoken)).toBe(
      "Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, moins hors plan 512 euros 05, moins reporté sur décembre 30 euros, reste du mois 126 euros 40.",
    );
  });

  it("a zero term gets no row: an empty month never reads − 0,00 € (audit question 2)", () => {
    const snapshot = {
      ...novClose().snapshot,
      savings: 0 as Cents,
      unplanned: 0 as Cents,
      rolloverCarried: 0 as Cents,
    };
    const { equation } = closeLinesView(snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    });
    expect(
      equation.terms.map((t) => [t.label, t.sign, plain(t.amount)]),
    ).toEqual([
      ["Revenus", null, "2 580,00 €"],
      ["Dépenses à date fixe", "−", "1 191,68 €"],
      ["Dépenses au fil du mois", "−", "390,70 €"],
    ]);
    expect(plain(equation.spoken)).toBe(
      "Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, reste du mois 126 euros 40.",
    );
  });

  it("an empty month: no term at all, the result still shows, 0,00 € included", () => {
    const snapshot = {
      ...novClose().snapshot,
      income: 0 as Cents,
      bills: 0 as Cents,
      spending: 0 as Cents,
      savings: 0 as Cents,
      unplanned: 0 as Cents,
      carriedIn: 0 as Cents,
      rolloverCarried: 0 as Cents,
      leftover: 0 as Cents,
    };
    const { equation } = closeLinesView(snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    });
    expect(equation.terms).toEqual([]);
    expect(equation.label).toBe("Reste du mois");
    expect(plain(equation.result)).toBe("0,00 €");
    expect(plain(equation.spoken)).toBe("Reste du mois 0 euro.");
    expect(plain(equation.resultSpoken)).toBe("Reste du mois 0 euro.");
  });

  it("no income: the first row keeps its minus", () => {
    const snapshot = {
      ...novClose().snapshot,
      income: 0 as Cents,
    };
    const { equation } = closeLinesView(snapshot, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    });
    expect([equation.terms[0]?.label, equation.terms[0]?.sign]).toEqual([
      "Dépenses à date fixe",
      "−",
    ]);
  });

  it("novembre's close skipped nothing: no _Pas ce mois-ci_ row", () => {
    const rows = novView().sections.flatMap((s) => s.rows);
    expect(rows.every((r) => r.skipped === null)).toBe(true);
  });

  const JAN6 = date("2027-01-06");
  /**
   * Décembre's close opened on 6 January 2027 (Review Focus 2): the server
   * has logged the automatic lines (Téléphone, Netflix, Prêt étudiant) and
   * the phone has them; Électricité and the provision are left à valider.
   */
  const decembre = () => {
    const data = seed();
    const input = monthInputFor(data, DEC, JAN6);
    const template = data.transactions[0];
    if (!input || !template) throw new Error("no décembre");
    data.transactions = [
      ...data.transactions,
      ...automaticToLog(input, JAN6).map(
        (e, i): Transaction => ({
          ...template,
          id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}` as Id,
          type: e.type,
          amount: e.amount,
          date: e.date,
          lineId: e.lineId,
          accountId: e.accountId ?? ids.accounts.compteCourant,
          toAccountId: e.toAccountId,
          toPotId: e.toPotId,
          potId: null,
          countsFor: null,
          paidFromPotId: e.paidFromPotId,
          description: null,
          name: null,
          emoji: null,
          tags: [],
          beforePocket: false,
          source: "automatic",
          occurrenceMonth: e.occurrenceMonth,
          deletedAt: null,
        }),
      ),
    ];
    const state = closeScreenState(data, DEC, JAN6);
    if (state.kind !== "open") throw new Error(state.kind);
    return state.preview;
  };

  it("décembre on 6 January: the carry from novembre after _Revenus_, Électricité and the provision as _Pas ce mois-ci_ rows at 0 €", () => {
    const preview = decembre();
    const skipped = openSkipped(preview, seed().overrides);
    // A purchase with no date not made is left out of the month too.
    expect(
      openSkipped(
        {
          ...preview,
          undone: [{ lineId: ids.lines.coiffeur, planned: 2500 }],
        },
        seed().overrides,
      ).lineIds,
    ).toEqual(expect.arrayContaining([ids.lines.coiffeur, ...skipped.lineIds]));
    expect(skipped.lineIds).toEqual(
      expect.arrayContaining([ids.lines.electricite, ids.lines.provision]),
    );
    const v = closeLinesView(preview, {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
      skipped,
    });
    const terms = v.equation.terms;
    expect(terms[0]?.label).toBe("Revenus");
    expect([terms[1]?.label, terms[1]?.sign, plain(terms[1]?.amount)]).toEqual([
      "Reporté de novembre",
      "+",
      "18,00 €",
    ]);
    expect(plain(v.equation.result)).toBe(
      plain(formatMoney(preview.leftover, { centsMode: "always" })),
    );
    // Review Focus 2: 2 580 + 18 − 1 120,48 − 252,20 − 300 − 42,50 − 105.
    expect(terms.map((t) => [t.label, t.sign, plain(t.amount)])).toEqual([
      ["Revenus", null, "2 580,00 €"],
      ["Reporté de novembre", "+", "18,00 €"],
      ["Dépenses à date fixe", "−", "1 120,48 €"],
      ["Dépenses au fil du mois", "−", "252,20 €"],
      ["Épargne", "−", "300,00 €"],
      ["Hors plan", "−", "42,50 €"],
      ["Reporté sur janvier", "−", "105,00 €"],
    ]);
    expect(v.equation.label).toBe("Reste du mois");
    expect(plain(v.equation.result)).toBe("777,82 €");
    const rows = v.sections.flatMap((s) => s.rows);
    const elec = rows.find((r) => r.lineId === ids.lines.electricite);
    expect(elec).toMatchObject({
      name: "Électricité",
      difference: "Pas ce mois-ci",
      collapsed: false,
      overTag: null,
      over: false,
      carry: false,
    });
    expect(plain(elec?.real)).toBe("0,00 €");
    // As on the web: _prévu 0 €_ (it counts 0 € in both columns), then
    // _Pas ce mois-ci · 68 € d’habitude_, the usual amount in pencil.
    expect(plain(elec?.planned)).toBe("prévu 0 €");
    expect(plain(elec?.plannedAmount)).toBe("0 €");
    expect(plain(elec?.skipped)).toBe("68 € d’habitude");
    expect(plain(elec?.spoken)).toBe(
      "Électricité, pas ce mois-ci, 68 euros d’habitude.",
    );
    // In its own kind: Électricité under Dépenses à date fixe, the provision under Épargne.
    const sectionOf = (id: Id) =>
      v.sections.find((s) => s.rows.some((r) => r.lineId === id))?.kind;
    expect(sectionOf(ids.lines.electricite)).toBe("bill");
    expect(sectionOf(ids.lines.provision)).toBe("savings");
    const provision = rows.find((r) => r.lineId === ids.lines.provision);
    expect(plain(provision?.skipped)).toBe("29,17 € d’habitude");
  });

  it("an item skipped in step 1 is gone from step 2, as from the summary: the close no longer skips it", () => {
    // Novembre reopened with Électricité's validation removed: due again.
    const data = reopened();
    data.transactions = data.transactions.filter(
      (t) =>
        !(
          t.lineId === ids.lines.electricite &&
          t.date >= "2026-11-05" &&
          t.date <= "2026-12-04"
        ),
    );
    const base = {
      lines: data.lines,
      groups: data.groups,
      firstMonth: false,
      overrides: data.overrides,
    };
    const opened = closeScreenState(data, NOV, TODAY);
    if (opened.kind !== "open") throw new Error(opened.kind);
    expect(opened.preview.unresolved.map((u) => u.lineId)).toContain(
      ids.lines.electricite,
    );
    // Left as it is, step 2 lists it as _Pas ce mois-ci_: the close skips it.
    const due = stepLinesView(opened.preview, base)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.lineId === ids.lines.electricite);
    expect(plain(due?.difference)).toBe("Pas ce mois-ci");
    // _Pas ce mois-ci_ tapped in step 1: an override of 0 for novembre.
    data.overrides = [
      ...data.overrides.filter(
        (o) => !(o.lineId === ids.lines.electricite && o.month === NOV),
      ),
      {
        id: "00000000-0000-4000-8000-0000000000e1" as Id,
        createdAt: "2026-12-10T08:00:00.000Z",
        updatedAt: "2026-12-10T08:00:00.000Z",
        lineId: ids.lines.electricite,
        month: NOV,
        amount: 0 as Cents,
      },
    ];
    const after = closeScreenState(data, NOV, TODAY);
    if (after.kind !== "open") throw new Error(after.kind);
    const rows = stepLinesView(after.preview, {
      ...base,
      overrides: data.overrides,
    }).sections.flatMap((s) => s.rows);
    expect(
      rows.find((r) => r.lineId === ids.lines.electricite),
    ).toBeUndefined();
    // What step 2 shows skipped is what the close will write (the server's
    // `skippedLineIds`: the items still unresolved at close time).
    const input = monthInputFor(data, NOV, TODAY);
    if (!input) throw new Error("no input");
    const willSkip = [
      ...new Set(closePreview(input, []).unresolved.map((u) => u.lineId)),
    ].sort();
    expect(
      rows
        .filter((r) => r.skipped !== null)
        .map((r) => r.lineId)
        .sort(),
    ).toEqual(willSkip);
  });

  it("a usual amount the owner had overridden shows that amount; a line validated since is a plain row again", () => {
    const preview = decembre();
    const elec = preview.unresolved.find(
      (u) => u.lineId === ids.lines.electricite,
    );
    if (!elec) throw new Error("Électricité not due");
    // The owner's override for décembre is the usual amount the skip
    // replaces (shared `skippedRows`), as the server's close records it.
    const override = {
      id: "00000000-0000-4000-8000-0000000000e2" as Id,
      createdAt: "2026-12-10T08:00:00.000Z",
      updatedAt: "2026-12-10T08:00:00.000Z",
      lineId: ids.lines.electricite,
      month: DEC,
      amount: 7500 as Cents,
    };
    const skipped = openSkipped(preview, [...seed().overrides, override]);
    expect(skipped.replacedOverrides).toEqual([
      { lineId: ids.lines.electricite, amount: 7500 },
    ]);
    const validated = {
      ...preview,
      lines: preview.lines.map((l) =>
        l.lineId === ids.lines.electricite
          ? { ...l, planned: 6800, actual: 7120 }
          : l,
      ),
    };
    const base = {
      lines: seed().lines,
      groups: seed().groups,
      firstMonth: false,
    };
    const before = closeLinesView(preview, { ...base, skipped })
      .sections.flatMap((s) => s.rows)
      .find((r) => r.lineId === ids.lines.electricite);
    expect(plain(before?.skipped)).toBe("75 € d’habitude");
    const after = closeLinesView(validated, { ...base, skipped })
      .sections.flatMap((s) => s.rows)
      .find((r) => r.lineId === ids.lines.electricite);
    expect(after?.skipped).toBeNull();
    expect(plain(after?.difference)).toBe("3,20 € de plus que prévu");
  });

  it("without an override of the owner's, the usual amount is the line's, whatever the due item planned; each line once", () => {
    const preview = decembre();
    const elec = preview.unresolved.find(
      (u) => u.lineId === ids.lines.electricite,
    );
    if (!elec) throw new Error("Électricité not due");
    const twice = {
      ...preview,
      unresolved: [
        { ...elec, planned: 7500 as Cents },
        { ...elec, planned: 7500 as Cents },
      ],
    };
    const others = seed().overrides.filter(
      (o) => !(o.lineId === ids.lines.electricite && o.month === DEC),
    );
    // A 0 € override is a skip, not a usual amount (the server leaves it out).
    const zero = {
      id: "00000000-0000-4000-8000-0000000000e3" as Id,
      createdAt: "2026-12-10T08:00:00.000Z",
      updatedAt: "2026-12-10T08:00:00.000Z",
      lineId: ids.lines.electricite,
      month: DEC,
      amount: 0 as Cents,
    };
    for (const overrides of [others, [...others, zero]]) {
      const skipped = openSkipped(twice, overrides);
      expect(skipped.lineIds).toEqual([ids.lines.electricite]);
      expect(skipped.replacedOverrides).toEqual([]);
      const row = closeLinesView(preview, {
        lines: seed().lines,
        groups: seed().groups,
        firstMonth: false,
        skipped,
      })
        .sections.flatMap((s) => s.rows)
        .find((r) => r.lineId === ids.lines.electricite);
      expect(plain(row?.skipped)).toBe("68 € d’habitude");
    }
  });

  it("a closed month lists what its close skipped (`effects`), a line missing from the snapshot last in its kind", () => {
    const close = novClose();
    const withEffects: MonthClose = {
      ...close,
      effects: {
        ...close.effects,
        skippedLineIds: [ids.lines.electricite],
        replacedOverrides: [],
      },
      snapshot: {
        ...close.snapshot,
        lines: close.snapshot.lines.filter(
          (l) => l.lineId !== ids.lines.electricite,
        ),
      },
    };
    const v = closedSummaryView(withEffects, {
      pots: seed().pots,
      lines: seed().lines,
      groups: seed().groups,
      carried: seed().carried,
      closes: seed().closes,
      pendingTransfers: seed().pendingTransfers,
      accounts: seed().accounts,
      firstMonth: false,
    });
    const bills = v.lines.sections.find((s) => s.kind === "bill");
    const last = bills?.rows.at(-1);
    expect(last?.lineId).toBe(ids.lines.electricite);
    expect(last?.difference).toBe("Pas ce mois-ci");
    expect(plain(last?.skipped)).toBe("68 € d’habitude");
    // The equation still adds up to the stored leftover.
    expect(plain(v.lines.equation.result)).toBe("126,40 €");
  });
});

describe("leftoverView (step 3)", () => {
  it("positive: the figure, how it's computed, the title and two options, nothing chosen", () => {
    const v = leftoverView(previewWith(12640), {
      pots: pots(),
      lines: seed().lines,
      closes: seed().closes,
    });
    expect(plain(v.text)).toBe("126,40 €");
    expect(plain(v.spoken)).toBe("Reste du mois de novembre : 126 euros 40.");
    expect(plain(v.explanation)).toBe(
      "156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux.",
    );
    expect(v.already).toBeNull();
    expect(v.alreadySpoken).toBeNull();
    // Spoken in words, never as € figures (MF-2).
    expect(v.explanationSpoken).toBe(
      "156 euros 40 restaient le 4 décembre, moins 30 euros reportés sur Cadeaux.",
    );
    expect(v.options.map((o) => o.descriptionSpoken)).toEqual([
      "Un virement à faire du compte courant vers la poche.",
      "126 euros 40 de plus à dépenser en décembre.",
    ]);
    expect(plain(v.title)).toBe("Que faire des 126,40 € ?");
    expect(v.toChoose).toBe(12640);
    expect(
      v.options.map((o) => [o.value, plain(o.label), plain(o.description)]),
    ).toEqual([
      [
        "pot",
        "Mettre dans une poche",
        "Un virement à faire du compte courant vers la poche.",
      ],
      [
        "carry",
        "Garder pour décembre",
        "126,40 € de plus à dépenser en décembre.",
      ],
    ]);
    // The last pot a close used first (Voyage, novembre's).
    expect(v.pots[0]?.id).toBe(ids.pots.voyage);
    expect(v.pots.map((p) => p.id)).toHaveLength(pots().length);
  });

  it("negative: _Comment couvrir_, keep or cover; the empty pots aren't offered", () => {
    const empty = pots().map((p) =>
      p.id === ids.pots.epargneGenerale ? { ...p, balance: 0 } : p,
    );
    const v = leftoverView(previewWith(-15000), {
      pots: empty,
      lines: seed().lines,
      closes: seed().closes,
    });
    expect(plain(v.text)).toBe("−150,00 €");
    expect(plain(v.spoken)).toBe(
      "Reste du mois de novembre : moins 150 euros.",
    );
    expect(plain(v.title)).toBe("Comment couvrir ces 150 € ?");
    expect(
      v.options.map((o) => [o.value, plain(o.label), plain(o.description)]),
    ).toEqual([
      [
        "carry",
        "Garder pour décembre",
        // A real amount always shows its cents (the money sweep).
        "150,00 € de moins à dépenser en décembre.",
      ],
      [
        "pot",
        "Couvrir avec une poche",
        "Un virement à faire de la poche vers le compte courant.",
      ],
    ]);
    expect(v.pots.map((p) => p.id)).not.toContain(ids.pots.epargneGenerale);
  });

  it("keep's sentence shows a whole-euro leftover with its cents; the title still speaks it", () => {
    const v = leftoverView(previewWith(15000), {
      pots: pots(),
      lines: seed().lines,
      closes: seed().closes,
    });
    const keep = v.options.find((o) => o.value === "carry");
    expect(plain(keep?.description)).toBe(
      "150,00 € de plus à dépenser en décembre.",
    );
    expect(plain(v.title)).toBe("Que faire des 150 € ?");
    expect(plain(v.titleSpoken)).toBe("Que faire des 150 euros ?");
  });

  it("zero: _Rien à reporter._ and no choice", () => {
    const v = leftoverView(previewWith(0), {
      pots: pots(),
      lines: seed().lines,
      closes: seed().closes,
    });
    expect(v.title).toBe("Rien à reporter.");
    expect(v.options).toEqual([]);
  });

  it("no pots: _Mettre dans une poche_ disabled with _Crée d’abord une poche_", () => {
    const v = leftoverView(previewWith(12640), {
      pots: [],
      lines: seed().lines,
      closes: seed().closes,
    });
    const pot = v.options.find((o) => o.value === "pot");
    expect(pot?.disabled).toBe(true);
    expect(pot?.note).toBe("Crée d’abord une poche");
    expect(v.noPots).toBe(true);
  });

  it("a reclose after a done transfer: _Déjà mis dans la poche Voyage : 126,40 €_, only the difference is chosen", () => {
    const v = leftoverView(
      previewWith(11440, { potId: ids.pots.voyage, amount: 12640 }),
      { pots: pots(), lines: seed().lines, closes: seed().closes },
    );
    expect(plain(v.text)).toBe("114,40 €");
    expect(plain(v.already)).toBe("Déjà mis dans la poche Voyage : 126,40 €");
    expect(plain(v.alreadySpoken)).toBe(
      "Déjà mis dans la poche Voyage : 126 euros 40",
    );
    expect(v.toChoose).toBe(-1200);
    expect(plain(v.title)).toBe("Comment couvrir ces 12 € ?");
  });

  it("the pot after the move, and a pot short of the deficit", () => {
    const voyage = pots().find((p) => p.id === ids.pots.voyage);
    const provision = pots().find((p) => p.id === ids.pots.provision);
    if (!voyage || !provision) throw new Error("pots");
    // 1 673,60 € before, + 126,40 €.
    expect(plain(potAfterText({ ...voyage, balance: 167360 }, 12640))).toBe(
      "Voyage : 1 800,00 € sur 3 000 €",
    );
    // The seed on 10 December: 180 € still to take back from Voyage. The
    // line is its balance after the move, as on the pot tile, not what it
    // can still cover (the web's figure until the Phase 5 gate).
    expect(
      plain(
        potAfterText({ ...voyage, balance: 392400, owedBack: 18000 }, 12640),
      ),
    ).toBe("Voyage : 4 050,40 € sur 3 000 €");
    expect(
      potAfterText(
        pots().find((p) => p.id === ids.pots.epargneGenerale) ?? voyage,
        12640,
      ),
    ).toBeNull();
    expect(plain(coverNote(provision, -15000, NOV))).toBe(
      "La poche Provision assurance auto couvre 116,68 €, les 33,32 € restants sont gardés pour décembre.",
    );
    expect(coverNote(voyage, -15000, NOV)).toBeNull();
  });

  it("the request: a pot with its id, keep, or nothing for a zero leftover", () => {
    expect(closeRequest(12640, "pot", ids.pots.voyage)).toEqual({
      kind: "pot",
      potId: ids.pots.voyage,
    });
    expect(closeRequest(-1200, "carry", null)).toEqual({ kind: "carry" });
    expect(closeRequest(0, null, null)).toBeNull();
    expect(() => closeRequest(12640, null, null)).toThrow(
      "Choisis quoi faire du reste",
    );
  });
});

describe("closedSummaryView", () => {
  const ctx = () => ({
    pots: seed().pots,
    lines: seed().lines,
    groups: seed().groups,
    carried: seed().carried,
    closes: seed().closes,
    pendingTransfers: seed().pendingTransfers,
    accounts: seed().accounts,
    firstMonth: false,
  });

  it("novembre: its header, the late change first, the leftover and where it went, _Rouvrir_", () => {
    const v = closedSummaryView(novClose(), ctx());
    expect(v.title).toBe("Novembre");
    expect(plain(v.subtitle)).toBe("Clôturé le 5 déc.");
    expect(plain(v.lateChange)).toBe("Modifié après clôture : −12 €");
    expect(plain(v.leftover)).toBe("126,40 €");
    expect(v.choice).toBe("Mis dans la poche Voyage");
    expect(v.reopen).toEqual({ label: "Rouvrir", blockedBy: null });
    expect(v.lines.sections).toHaveLength(4);
    // The overflow's name (09-content: _Plus d’actions pour [nom]_).
    expect(moreActionsLabel(NOV)).toBe("Plus d’actions pour novembre");
  });

  it("an older closed month: _Rouvre d’abord novembre._; kept: _Gardé pour [mois] : [montant]_", () => {
    const oct = seed().closes.find((c) => c.month === OCT);
    if (!oct) throw new Error("no octobre");
    const v = closedSummaryView(
      { ...oct, leftoverChoice: { kind: "carry" } },
      ctx(),
    );
    expect(v.reopen).toEqual({
      label: "Rouvre d’abord novembre.",
      blockedBy: NOV,
    });
    expect(plain(v.choice)).toBe(`Gardé pour novembre : ${plain(v.leftover)}`);
    expect(v.lateChange).toBeNull();
  });

  // Review Focus 3: novembre closed into Voyage, the transfer done 7 déc.,
  // then reopened, a 12 € expense added, and closed again on 12 déc.:
  // 114,40 € left, 126,40 € already sent, so only −12 € was chosen.
  const reclosed = (choice: MonthClose["leftoverChoice"]): MonthClose => {
    const c = novClose();
    return {
      ...c,
      closedAt: "2026-12-12T10:00:00.000Z",
      leftoverChoice: choice,
      snapshot: { ...c.snapshot, leftover: 11440 },
    };
  };
  const RECLOSE_AT = "2026-12-12T10:00:00.000Z";

  it("a reclose kept for décembre: _Gardé pour décembre_ with what was carried (−12 €), not the whole leftover", () => {
    const close = reclosed({ kind: "carry" });
    const base = ctx();
    const carried = [
      ...base.carried.filter((c) => c.fromMonth !== NOV),
      {
        id: "0193a000-0000-7000-8000-00000000c0de" as Id,
        createdAt: RECLOSE_AT,
        updatedAt: RECLOSE_AT,
        intoMonth: DEC,
        amount: -1200,
        reason: "leftover" as const,
        fromMonth: NOV,
        lineId: null,
      },
    ];
    const v = closedSummaryView(close, { ...base, carried });
    expect(plain(v.leftover)).toBe("114,40 €");
    expect(plain(v.choice)).toBe("Gardé pour décembre : −12,00 €");
    // French typography: a no-break space before the colon.
    expect(v.choice).toContain("décembre :");
  });

  it("a reclose covered from Voyage (−12 € chosen): _Clôturé, couvert par la poche Voyage_, not _Mis dans la poche_", () => {
    const close = reclosed({ kind: "pot", potId: ids.pots.voyage });
    const base = ctx();
    const done = base.pendingTransfers.find((p) => p.sourceMonth === NOV);
    if (!done) throw new Error("no novembre transfer");
    const cover = {
      ...done,
      id: "0193a000-0000-7000-8000-00000000c0df" as Id,
      kind: "coverFromPot" as const,
      fromAccountId: done.toAccountId,
      fromPotId: ids.pots.voyage,
      toAccountId: done.fromAccountId,
      toPotId: null,
      amount: 1200,
      doneAt: null,
      transferTransactionId: null,
      createdAt: RECLOSE_AT,
      updatedAt: RECLOSE_AT,
    };
    const v = closedSummaryView(close, {
      ...base,
      carried: base.carried.filter((c) => c.fromMonth !== NOV),
      pendingTransfers: [...base.pendingTransfers, cover],
    });
    expect(v.choice).toBe("Clôturé, couvert par la poche Voyage");
  });

  it("a reclose whose leftover equals what was already sent (nothing moved): _Déjà mis dans la poche Voyage : 126,40 €_, not _Mis dans la poche_", () => {
    const c = novClose();
    const close: MonthClose = {
      ...c,
      closedAt: RECLOSE_AT,
      leftoverChoice: { kind: "pot", potId: ids.pots.voyage },
    };
    const base = ctx();
    const v = closedSummaryView(close, {
      ...base,
      carried: base.carried.filter((x) => x.fromMonth !== NOV),
    });
    expect(plain(v.leftover)).toBe("126,40 €");
    expect(plain(v.choice)).toBe("Déjà mis dans la poche Voyage : 126,40 €");
  });

  it("a partial cover: names what the pot covered and what was kept for décembre", () => {
    // Novembre −150 € covered by Voyage holding 100 €: a 100 € coverFromPot
    // and a −50 € leftover carry, both written by this close.
    const c = novClose();
    const close: MonthClose = {
      ...c,
      closedAt: RECLOSE_AT,
      leftoverChoice: { kind: "pot", potId: ids.pots.voyage },
      snapshot: { ...c.snapshot, leftover: -15000 },
    };
    const base = ctx();
    const done = base.pendingTransfers.find((p) => p.sourceMonth === NOV);
    if (!done) throw new Error("no novembre transfer");
    const cover = {
      ...done,
      id: "0193a000-0000-7000-8000-00000000c0e0" as Id,
      kind: "coverFromPot" as const,
      fromAccountId: done.toAccountId,
      fromPotId: ids.pots.voyage,
      toAccountId: done.fromAccountId,
      toPotId: null,
      amount: 10000,
      doneAt: null,
      transferTransactionId: null,
      createdAt: RECLOSE_AT,
      updatedAt: RECLOSE_AT,
    };
    const rest = {
      id: "0193a000-0000-7000-8000-00000000c0e1" as Id,
      createdAt: RECLOSE_AT,
      updatedAt: RECLOSE_AT,
      intoMonth: DEC,
      amount: -5000,
      reason: "leftover" as const,
      fromMonth: NOV,
      lineId: null,
    };
    const v = closedSummaryView(close, {
      ...base,
      carried: [...base.carried.filter((x) => x.fromMonth !== NOV), rest],
      pendingTransfers: [
        ...base.pendingTransfers.filter((p) => p.sourceMonth !== NOV),
        cover,
      ],
    });
    expect(plain(v.choice)).toBe(
      "La poche Voyage couvre 100 €, les 50 € restants sont gardés pour décembre.",
    );
  });

  // Owner round 2, item 9: a close's transfer ignored (its soft delete) keeps
  // the choice and adds what it left; the figures don't change.
  const ignoredAt = "2026-12-08T10:00:00.000Z";
  /** Novembre's leftover transfer, never done, then ignored. */
  function withIgnored(
    over: (p: LocalData["pendingTransfers"][number]) => object = () => ({}),
  ) {
    const base = ctx();
    return {
      ...base,
      pendingTransfers: base.pendingTransfers.map((p) =>
        p.sourceMonth === NOV && p.kind === "leftoverToPot"
          ? {
              ...p,
              doneAt: null,
              transferTransactionId: null,
              deletedAt: ignoredAt,
              ...over(p),
            }
          : p,
      ),
    };
  }

  it("a leftover put in a pot, its transfer ignored: the choice stays, the note says the money stayed on the account", () => {
    const v = closedSummaryView(novClose(), withIgnored());
    expect(v.choice).toBe("Mis dans la poche Voyage");
    expect(plain(v.ignored)).toBe(
      "Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant.",
    );
    expect(plain(v.leftover)).toBe("126,40 €");
    expect(plain(v.lateChange)).toBe("Modifié après clôture : −12 €");
  });

  it("a deficit covered by a pot, its transfer ignored: the pot kept its money", () => {
    const c = novClose();
    const close: MonthClose = {
      ...c,
      snapshot: { ...c.snapshot, leftover: -15000 },
    };
    const v = closedSummaryView(
      close,
      withIgnored((p) => ({
        kind: "coverFromPot",
        fromAccountId: p.toAccountId,
        fromPotId: p.toPotId,
        toAccountId: p.fromAccountId,
        toPotId: null,
        amount: 15000,
      })),
    );
    expect(v.choice).toBe("Clôturé, couvert par la poche Voyage");
    expect(plain(v.ignored)).toBe(
      "Couvert par la poche Voyage, virement ignoré : la poche a gardé son argent.",
    );
  });

  it("no note while the transfer waits or once it is done", () => {
    expect(closedSummaryView(novClose(), ctx()).ignored).toBeNull();
    const waiting = withIgnored(() => ({ deletedAt: null }));
    expect(closedSummaryView(novClose(), waiting).ignored).toBeNull();
  });
});

describe("amountsInWords (ledger MF-2)", () => {
  it("speaks a negative figure with its sign in words", () => {
    expect(amountsInWords("−20\u00A0€ restaient le 4 décembre.")).toBe(
      "moins 20 euros restaient le 4 décembre.",
    );
    expect(amountsInWords("Il manquait −1\u202F234,50\u00A0€.")).toBe(
      "Il manquait moins 1234 euros 50.",
    );
  });
});
