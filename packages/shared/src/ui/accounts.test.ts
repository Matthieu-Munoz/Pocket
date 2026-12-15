// The wording Comptes, the pot, loan and instalment details, Add's pot
// payment, Plan's instalment and set-aside forms and the correct-balance sheet
// show and speak, once for both apps (Phase 4, lane pots-shared, Task S1).
// Values from the plan's seed figures (example world, Thursday 10 December
// 2026), accounts.md, pocket-components, plan.md, patterns and 09-content.
// Engine results are literal values of the K1 types: the engine lane fills
// the functions in parallel.
import { describe, expect, it } from "vitest";
import type { AccountWithBalance } from "../api/accounts";
import type { PotWithBalance } from "../api/pots";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { budgetMonthOf } from "../engine/calendar";
import type {
  InstalmentProgress,
  LoanProgress,
  PotPace,
  SetAsideProposal,
} from "../engine/types";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNTS_COPY,
  accountRowView,
  checkedNote,
  comptesBadge,
  correctedMessage,
  correctPreview,
  instalmentPreview,
  instalmentView,
  loanRowView,
  nestedPotSpoken,
  pendingExpenseName,
  pendingRowView,
  pendingTransfersKey,
  potOverdrawnError,
  potPaymentLine,
  potTileView,
  setAsideCatchUpText,
  setAsideSummary,
  unassignedSpoken,
} from "./accounts";
import { bannerFor } from "./home";

/** U+00A0, before `:` and `€`. */
const NB = "\u00a0";
/** U+202F, thousands and before `;`. */
const NN = "\u202f";
/** U+2212, the real minus. */
const MINUS = "−";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;
/** The budget month of TODAY (months start on the 5th). */
const CURRENT = m("2026-12");
const A = X.accounts;
const P = X.pots;
const L = X.lines;

const pot = (id: Id, balance: number, owedBack: number): PotWithBalance => {
  const found = W.pots.find((p) => p.id === id);
  if (!found) throw new Error(`no pot ${id}`);
  return { ...found, balance, owedBack };
};
const account = (id: Id, balance: number): AccountWithBalance => {
  const found = W.accounts.find((a) => a.id === id);
  if (!found) throw new Error(`no account ${id}`);
  return { ...found, balance };
};
const pending = (id: Id): PendingTransfer => {
  const found = W.pendingTransfers.find((p) => p.id === id);
  if (!found) throw new Error(`no pending transfer ${id}`);
  return found;
};

/** Voyage on the 10th (plan, seed figures; Task E4's `potTargetPace`). */
const VOYAGE_PACE: PotPace = {
  monthly: 20000,
  months: 6,
  targetAmount: 300000,
  targetMonth: m("2027-06"),
  projectedAtTarget: 282000,
  neededMonthly: 23000,
  reachedIn: null,
  fromBill: null,
};
const PROVISION_PACE: PotPace = {
  monthly: 2917,
  months: 8,
  targetAmount: 35000,
  targetMonth: m("2027-07"),
  projectedAtTarget: 35004,
  neededMonthly: null,
  reachedIn: m("2027-07"),
  fromBill: L.assuranceAuto,
};
const NO_TARGET_PACE: PotPace = {
  monthly: 10000,
  months: 0,
  targetAmount: null,
  targetMonth: null,
  projectedAtTarget: null,
  neededMonthly: null,
  reachedIn: null,
  fromBill: null,
};

describe("potTileView (pocket-components § Pot tile, accounts.md § Pot detail)", () => {
  const voyage = potTileView(
    pot(P.voyage, 180000, 18000),
    VOYAGE_PACE,
    "Livret A",
    {
      current: CURRENT,
    },
  );

  it("Voyage on the seed: balance, bar, target, projection, à reprendre", () => {
    expect(voyage).toEqual({
      name: "Voyage",
      account: "Livret A",
      balance: `1${NN}800,00${NB}€`,
      available: 162000,
      availableText: `1${NN}620,00${NB}€`,
      empty: false,
      bar: { fill: 162000, owed: 18000, track: 300000 },
      target: `1${NN}800,00${NB}€ sur 3${NN}000${NB}€ (objectif juin)`,
      targetDetail: `sur 3${NN}000${NB}€ (objectif juin)`,
      projection: {
        text: `200${NB}€ par mois, à ce rythme 2${NN}820${NB}€ en juin`,
        tone: "pencil",
      },
      pending: `180${NB}€ à reprendre`,
      owedNote: `dont 180${NB}€ à reprendre`,
      fact: {
        kind: "needed",
        text: `Pour juin, il faudrait 230${NB}€ par mois`,
      },
      pendingAction: "Voir le virement à faire",
      spoken:
        "Poche Voyage, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre.",
    });
  });

  it("ahead of its target: … objectif atteint en avril, no il faudrait", () => {
    const view = potTileView(
      pot(P.voyage, 180000, 0),
      {
        ...VOYAGE_PACE,
        monthly: 30000,
        projectedAtTarget: 360000,
        neededMonthly: null,
        reachedIn: m("2027-04"),
      },
      "Livret A",
      { current: CURRENT },
    );
    expect(view.projection).toEqual({
      text: `300${NB}€ par mois, à ce rythme objectif atteint en avril`,
      tone: "pencil",
    });
    expect(view.fact).toBeNull();
    expect(view.pending).toBeNull();
    expect(view.pendingAction).toBeNull();
    expect(view.spoken).toBe(
      "Poche Voyage, 1800 euros, objectif 3000 euros en juin, 300 euros par mois prévus, à ce rythme objectif atteint en avril.",
    );
  });

  it("the provision: the bill is the target, read as any pot's (objectif juillet, Q6), planned cents kept", () => {
    const view = potTileView(
      pot(P.provision, 11668, 0),
      PROVISION_PACE,
      "Livret A",
      { current: CURRENT },
    );
    expect(view.balance).toBe(`116,68${NB}€`);
    expect(view.bar).toEqual({ fill: 11668, owed: 0, track: 35000 });
    expect(view.target).toBe(`116,68${NB}€ sur 350${NB}€ (objectif juillet)`);
    expect(view.targetDetail).toBe(`sur 350${NB}€ (objectif juillet)`);
    expect(view.projection).toEqual({
      text: `29,17${NB}€ par mois`,
      tone: "pencil",
    });
    expect(view.fact).toBeNull();
    expect(view.spoken).toBe(
      "Poche Provision assurance auto, 116 euros 68, objectif 350 euros en juillet, 29 euros 17 par mois prévus.",
    );
  });

  it("no target: no bar, no target line, the monthly amount only", () => {
    const view = potTileView(
      pot(P.epargneGenerale, 408000, 0),
      NO_TARGET_PACE,
      "Livret A",
      { current: CURRENT },
    );
    expect(view.bar).toBeNull();
    expect(view.target).toBeNull();
    expect(view.targetDetail).toBeNull();
    expect(view.projection).toEqual({
      text: `100${NB}€ par mois`,
      tone: "pencil",
    });
    expect(view.fact).toBeNull();
    expect(view.spoken).toBe(
      "Poche Épargne générale, 4080 euros, 100 euros par mois prévus.",
    );
  });

  it("no target and no savings line: no projection", () => {
    const view = potTileView(
      pot(P.epargneGenerale, 408000, 0),
      { ...NO_TARGET_PACE, monthly: 0 },
      "Livret A",
      { current: CURRENT },
    );
    expect(view.projection).toBeNull();
    expect(view.spoken).toBe("Poche Épargne générale, 4080 euros.");
  });

  it("a target without a date: _1 800,00 € sur 3 000 €_ and _200 € par mois_", () => {
    const view = potTileView(
      pot(P.voyage, 180000, 0),
      {
        ...VOYAGE_PACE,
        targetMonth: null,
        months: 0,
        projectedAtTarget: null,
        neededMonthly: null,
      },
      "Livret A",
      { current: CURRENT },
    );
    expect(view.target).toBe(`1${NN}800,00${NB}€ sur 3${NN}000${NB}€`);
    expect(view.projection?.text).toBe(`200${NB}€ par mois`);
    expect(view.fact).toBeNull();
    expect(view.spoken).toBe(
      "Poche Voyage, 1800 euros, objectif 3000 euros, 200 euros par mois prévus.",
    );
  });

  it("target reached: full bar, _Objectif atteint_ in ink, no celebration", () => {
    const view = potTileView(
      pot(P.voyage, 300000, 0),
      {
        ...VOYAGE_PACE,
        projectedAtTarget: 420000,
        neededMonthly: null,
        reachedIn: m("2026-12"),
      },
      "Livret A",
      { current: CURRENT },
    );
    expect(view.target).toBe(
      `3${NN}000,00${NB}€ sur 3${NN}000${NB}€ (objectif juin)`,
    );
    expect(view.bar).toEqual({ fill: 300000, owed: 0, track: 300000 });
    expect(view.projection).toEqual({ text: "Objectif atteint", tone: "ink" });
    expect(view.spoken).toBe(
      "Poche Voyage, 3000 euros, objectif 3000 euros en juin. Objectif atteint.",
    );
  });

  it("the bar never runs past the target (owed back clipped)", () => {
    const view = potTileView(
      pot(P.voyage, 320000, 30000),
      { ...VOYAGE_PACE, neededMonthly: null },
      "Livret A",
      { current: CURRENT },
    );
    expect(view.bar).toEqual({ fill: 290000, owed: 10000, track: 300000 });
  });

  it("a target month passed: the detail says by how much, no judgement", () => {
    const passed = {
      ...VOYAGE_PACE,
      targetMonth: m("2026-06"),
      months: 0,
      projectedAtTarget: null,
      neededMonthly: null,
    };
    const over = potTileView(pot(P.voyage, 312000, 0), passed, "Livret A", {
      current: CURRENT,
    });
    expect(over.fact).toEqual({
      kind: "over",
      text: `Objectif de juin dépassé de 120${NB}€`,
    });
    expect(over.projection).toEqual({ text: "Objectif atteint", tone: "ink" });
    const short = potTileView(pot(P.voyage, 270000, 0), passed, "Livret A", {
      current: CURRENT,
    });
    expect(short.fact).toEqual({
      kind: "short",
      text: `Il manquait 300${NB}€ en juin`,
    });
    expect(short.projection?.text).toBe(`200${NB}€ par mois`);
    const octobre = potTileView(
      pot(P.voyage, 270000, 0),
      { ...passed, targetMonth: m("2026-10") },
      "Livret A",
      { current: CURRENT },
    );
    expect(octobre.fact?.text).toBe(`Il manquait 300${NB}€ en octobre`);
    expect(
      potTileView(
        pot(P.voyage, 312000, 0),
        { ...passed, targetMonth: m("2026-04") },
        "Livret A",
        { current: CURRENT },
      ).fact?.text,
    ).toBe(`Objectif d’avril dépassé de 120${NB}€`);
  });

  it("the target month is the current one, its savings settled, short: no fact (no il faudrait, no Il manquait)", () => {
    // Voyage on 2027-06-10 (Task E4's potTargetPace): June's 200 € settled.
    const june = m("2027-06");
    const view = potTileView(
      pot(P.voyage, 280000, 0),
      {
        ...VOYAGE_PACE,
        months: 0,
        projectedAtTarget: 280000,
        neededMonthly: null,
      },
      "Livret A",
      { current: june },
    );
    expect(view.fact).toBeNull();
    expect(view.projection).toEqual({
      text: `200${NB}€ par mois, à ce rythme 2${NN}800${NB}€ en juin`,
      tone: "pencil",
    });
  });

  it("a target a year away or more names its year", () => {
    const view = potTileView(
      pot(P.voyage, 180000, 0),
      { ...VOYAGE_PACE, targetMonth: m("2028-06") },
      "Livret A",
      { current: CURRENT },
    );
    expect(view.target).toBe(
      `1${NN}800,00${NB}€ sur 3${NN}000${NB}€ (objectif juin 2028)`,
    );
    expect(view.fact?.text).toBe(
      `Pour juin 2028, il faudrait 230${NB}€ par mois`,
    );
  });

  it("an empty pot: available 0, _La poche est vide_", () => {
    const view = potTileView(
      pot(P.voyage, 18000, 18000),
      VOYAGE_PACE,
      "Livret A",
      {
        current: CURRENT,
      },
    );
    expect(view.available).toBe(0);
    expect(view.empty).toBe(true);
    expect(ACCOUNTS_COPY.potEmpty).toBe("La poche est vide");
  });
});

describe("accountRowView (pocket-components § Account row)", () => {
  it("the default account named as its type: meta _par défaut_ alone (S8)", () => {
    expect(
      accountRowView(account(A.compteCourant, 148235), {
        isDefault: true,
        potCount: 0,
      }),
    ).toEqual({
      name: "Compte courant",
      meta: "par défaut",
      balance: `1${NN}482,35${NB}€`,
      spoken: "Compte courant, compte par défaut, solde 1482 euros 35.",
    });
  });

  it("a savings account counts its pots", () => {
    const view = accountRowView(account(A.livretA, 620000), {
      isDefault: false,
      potCount: 3,
    });
    expect(view.meta).toBe("Compte épargne, 3 poches");
    expect(view.balance).toBe(`6${NN}200,00${NB}€`);
    expect(view.spoken).toBe(
      "Livret A, compte épargne, 3 poches, solde 6200 euros.",
    );
    expect(
      accountRowView(account(A.livretA, 620000), {
        isDefault: false,
        potCount: 1,
      }).meta,
    ).toBe("Compte épargne, 1 poche");
    expect(
      accountRowView(account(A.livretA, 620000), {
        isDefault: false,
        potCount: 0,
      }).meta,
    ).toBe("Compte épargne");
  });

  it("the type isn't said twice when it's the name", () => {
    const view = accountRowView(account(A.carteTitresRestaurant, 14350), {
      isDefault: false,
      potCount: 0,
    });
    expect(view.meta).toBeNull();
    expect(view.spoken).toBe("Carte titres-restaurant, solde 143 euros 50.");
    const cash = accountRowView(account(A.especes, 4000), {
      isDefault: false,
      potCount: 0,
    });
    expect(cash.meta).toBeNull();
    expect(cash.spoken).toBe("Espèces, solde 40 euros.");
  });

  it("an account with its own name keeps its type in the meta", () => {
    const view = accountRowView(
      { ...account(A.compteCourant, 148235), name: "Boursorama" },
      { isDefault: true, potCount: 0 },
    );
    expect(view.meta).toBe("Compte courant, par défaut");
    expect(view.spoken).toBe(
      "Boursorama, compte par défaut, solde 1482 euros 35.",
    );
  });

  it("a negative balance is ink with U+2212", () => {
    const view = accountRowView(account(A.compteCourant, -3210), {
      isDefault: true,
      potCount: 0,
    });
    expect(view.balance).toBe(`${MINUS}32,10${NB}€`);
    expect(view.spoken).toBe(
      "Compte courant, compte par défaut, solde moins 32 euros 10.",
    );
  });

  it("an archived account: meta _Archivé_", () => {
    const view = accountRowView(
      { ...account(A.especes, 4000), archivedAt: "2026-12-09T10:00:00.000Z" },
      { isDefault: false, potCount: 0 },
    );
    expect(view.meta).toBe("Archivé");
    expect(view.spoken).toBe("Espèces, solde 40 euros, archivé.");
  });

  it("names every account type", () => {
    expect(ACCOUNT_KIND_LABELS).toEqual({
      current: "Compte courant",
      savings: "Compte épargne",
      mealVoucher: "Carte titres-restaurant",
      cash: "Espèces",
      loan: "Prêt",
    });
  });
});

describe("checkedNote", () => {
  it("_Vérifié le 10 déc._, R23's 1er, nothing when never checked", () => {
    expect(checkedNote(d("2026-12-10"))).toBe("Vérifié le 10 déc.");
    expect(checkedNote(d("2026-12-01"))).toBe("Vérifié le 1er déc.");
    expect(checkedNote(null)).toBeNull();
  });
});

const PRET_AUTO: LoanProgress = {
  lineId: L.pretAuto,
  payment: 21600,
  dueDay: 10,
  endMonth: m("2028-03"),
  made: 33,
  total: 48,
  remainingPayments: 15,
  projectedEnd: m("2028-03"),
  paidOff: false,
};

describe("loanRowView (pocket-components § Loan row, accounts.md § Loan detail)", () => {
  it("Prêt auto on the seed", () => {
    expect(
      loanRowView(account(A.pretAuto, 324000), PRET_AUTO, CURRENT),
    ).toEqual({
      name: "Prêt auto",
      meta: `216${NB}€ par mois`,
      remainingLabel: "Reste à payer",
      remaining: `3${NN}240,00${NB}€`,
      bar: { made: 33, total: 48 },
      count: "Encore 15 paiements, jusqu’en mars 2028",
      rows: [
        { label: "Mensualité", value: `216${NB}€ le 10` },
        { label: "Fin", value: "Mars 2028" },
        { label: "Restants", value: "15 paiements" },
      ],
      mismatch: null,
      spoken:
        "Prêt auto, reste à payer 3240 euros, 216 euros par mois, encore 15 paiements, jusqu’en mars 2028.",
    });
  });

  it("Prêt étudiant on the seed", () => {
    const view = loanRowView(
      account(A.pretEtudiant, 123500),
      {
        lineId: L.pretEtudiant,
        payment: 9500,
        dueDay: 15,
        endMonth: m("2027-12"),
        made: 23,
        total: 36,
        remainingPayments: 13,
        projectedEnd: m("2027-12"),
        paidOff: false,
      },
      CURRENT,
    );
    expect(view.meta).toBe(`95${NB}€ par mois`);
    expect(view.remaining).toBe(`1${NN}235,00${NB}€`);
    expect(view.count).toBe("Encore 13 paiements, jusqu’en décembre 2027");
    expect(view.rows[2]).toEqual({ label: "Restants", value: "13 paiements" });
  });

  it("start month unknown: no bar, the same count line", () => {
    const view = loanRowView(
      account(A.pretAuto, 324000),
      { ...PRET_AUTO, made: null, total: null },
      CURRENT,
    );
    expect(view.bar).toBeNull();
    expect(view.count).toBe("Encore 15 paiements, jusqu’en mars 2028");
    expect(view.spoken).toBe(
      "Prêt auto, reste à payer 3240 euros, 216 euros par mois, encore 15 paiements, jusqu’en mars 2028.",
    );
    expect(
      loanRowView(
        account(A.pretAuto, 21600),
        {
          ...PRET_AUTO,
          made: null,
          total: null,
          remainingPayments: 1,
        },
        CURRENT,
      ).count,
    ).toBe("Encore 1 paiement, jusqu’en mars 2028");
  });

  it("its last payment month: _Encore 1 paiement, jusqu’en décembre 2026_", () => {
    const view = loanRowView(
      account(A.pretAuto, 21600),
      {
        ...PRET_AUTO,
        endMonth: m("2026-12"),
        made: 47,
        remainingPayments: 1,
        projectedEnd: m("2026-12"),
      },
      CURRENT,
    );
    expect(view.meta).toBe(`216${NB}€ par mois`);
    expect(view.count).toBe("Encore 1 paiement, jusqu’en décembre 2026");
    expect(view.rows[2]).toEqual({ label: "Restants", value: "1 paiement" });
  });

  it("paid off: _Remboursé_, full bar, remaining 0,00 €", () => {
    const view = loanRowView(
      account(A.pretAuto, 0),
      {
        ...PRET_AUTO,
        made: 48,
        remainingPayments: 0,
        paidOff: true,
      },
      CURRENT,
    );
    expect(view.remaining).toBe(`0,00${NB}€`);
    expect(view.count).toBe("Remboursé");
    expect(view.bar).toEqual({ made: 48, total: 48 });
    expect(view.rows.map((r) => r.label)).toEqual(["Mensualité", "Fin"]);
    expect(view.spoken).toBe(
      "Prêt auto, reste à payer 0 euro, 216 euros par mois, remboursé.",
    );
  });

  it("projected end more than a month off: the detail says so", () => {
    expect(
      loanRowView(
        account(A.pretAuto, 367200),
        { ...PRET_AUTO, remainingPayments: 17, projectedEnd: m("2028-05") },
        CURRENT,
      ).mismatch,
    ).toBe("Au rythme actuel, le prêt finirait en mai 2028.");
    expect(
      loanRowView(
        account(A.pretAuto, 345600),
        { ...PRET_AUTO, remainingPayments: 16, projectedEnd: m("2028-04") },
        CURRENT,
      ).mismatch,
    ).toBeNull();
  });

  it("a loan with no line: no meta, no rows", () => {
    const view = loanRowView(
      account(A.pretAuto, 324000),
      {
        lineId: null,
        payment: null,
        dueDay: null,
        endMonth: null,
        made: null,
        total: null,
        remainingPayments: null,
        projectedEnd: null,
        paidOff: false,
      },
      CURRENT,
    );
    expect(view.meta).toBeNull();
    expect(view.rows).toEqual([]);
    expect(view.count).toBeNull();
    expect(view.bar).toBeNull();
    expect(view.spoken).toBe("Prêt auto, reste à payer 3240 euros.");
  });

  it("the current month is the budget month, not the calendar one", () => {
    // 2 March 2027 with months starting on the 5th: still février 2027.
    const lastInFebruary = loanRowView(
      account(A.pretAuto, 21600),
      {
        ...PRET_AUTO,
        endMonth: m("2027-02"),
        made: 47,
        remainingPayments: 1,
        projectedEnd: m("2027-02"),
      },
      budgetMonthOf(d("2027-03-02"), W.rules),
    );
    expect(lastInFebruary.meta).toBe(`216${NB}€ par mois`);
    expect(lastInFebruary.count).toBe(
      "Encore 1 paiement, jusqu’en février 2027",
    );
    const endsInMarch = loanRowView(
      account(A.pretAuto, 43200),
      {
        ...PRET_AUTO,
        endMonth: m("2027-03"),
        made: 46,
        remainingPayments: 2,
        projectedEnd: m("2027-03"),
      },
      budgetMonthOf(d("2027-03-02"), W.rules),
    );
    expect(endsInMarch.count).toBe("Encore 2 paiements, jusqu’en mars 2027");
  });

  it("one payment made: what's left is counted", () => {
    const view = loanRowView(
      account(A.pretAuto, 1015200),
      { ...PRET_AUTO, made: 1, remainingPayments: 47 },
      CURRENT,
    );
    expect(view.count).toBe("Encore 47 paiements, jusqu’en mars 2028");
    expect(view.bar).toEqual({ made: 1, total: 48 });
    expect(view.spoken).toBe(
      "Prêt auto, reste à payer 10152 euros, 216 euros par mois, encore 47 paiements, jusqu’en mars 2028.",
    );
    expect(
      loanRowView(
        account(A.pretAuto, 1036800),
        { ...PRET_AUTO, made: 0, remainingPayments: 48 },
        CURRENT,
      ).count,
    ).toBe("Encore 48 paiements, jusqu’en mars 2028");
  });

  it("a due day of 1: _le 1er_", () => {
    expect(
      loanRowView(
        account(A.pretAuto, 324000),
        { ...PRET_AUTO, dueDay: 1 },
        CURRENT,
      ).rows[0],
    ).toEqual({ label: "Mensualité", value: `216${NB}€ le 1er` });
  });
});

const ORDINATEUR: InstalmentProgress = {
  count: 4,
  made: 2,
  paid: 60000,
  toPay: 60000,
  lastMonth: m("2027-02"),
  payments: [
    { month: m("2026-11"), amount: 30000, settled: true },
    { month: m("2026-12"), amount: 30000, settled: true },
    { month: m("2027-01"), amount: 30000, settled: false },
    { month: m("2027-02"), amount: 30000, settled: false },
  ],
};

describe("instalmentView (pocket-components § Instalment progress)", () => {
  it("Ordinateur in full", () => {
    expect(
      instalmentView(ORDINATEUR, "Ordinateur", "full", { current: CURRENT }),
    ).toEqual({
      title: `Ordinateur${NB}: 2 paiements sur 4`,
      bar: {
        kind: "segments",
        segments: [
          { month: "2026-11", amount: 30000, state: "paid", due: false },
          { month: "2026-12", amount: 30000, state: "paid", due: false },
          { month: "2027-01", amount: 30000, state: "toPay", due: false },
          { month: "2027-02", amount: 30000, state: "toPay", due: false },
        ],
      },
      paid: `Déjà payé 600,00${NB}€`,
      toPay: `Reste à payer 600${NB}€`,
      last: "Dernier paiement en février",
      finished: false,
      spoken:
        "Ordinateur, 2 paiements sur 4, déjà payé 600 euros, reste à payer 600 euros prévus, dernier paiement en février.",
    });
  });

  it("compact: _2 paiements sur 4_, no bar", () => {
    const view = instalmentView(ORDINATEUR, "Ordinateur", "compact", {
      current: CURRENT,
    });
    expect(view.title).toBe("2 paiements sur 4");
    expect(view.bar).toBeNull();
  });

  it("the next payment due this month and not settled gets the dashed outline", () => {
    const view = instalmentView(ORDINATEUR, "Ordinateur", "full", {
      current: m("2027-01"),
    });
    expect(
      view.bar?.kind === "segments" && view.bar.segments.map((s) => s.due),
    ).toEqual([false, false, true, false]);
  });

  it("due this budget month, not this calendar month", () => {
    // 2 March 2027 with months starting on the 5th: still février 2027.
    const february: InstalmentProgress = {
      ...ORDINATEUR,
      made: 3,
      paid: 90000,
      toPay: 30000,
      payments: ORDINATEUR.payments.map((p) => ({
        ...p,
        settled: p.month !== "2027-02",
      })),
    };
    const view = instalmentView(february, "Ordinateur", "full", {
      current: budgetMonthOf(d("2027-03-02"), W.rules),
    });
    expect(
      view.bar?.kind === "segments" && view.bar.segments.map((s) => s.due),
    ).toEqual([false, false, false, true]);
  });

  it("0 and 1 payment made take the singular", () => {
    const none: InstalmentProgress = {
      ...ORDINATEUR,
      made: 0,
      paid: 0,
      toPay: 120000,
      payments: ORDINATEUR.payments.map((p) => ({ ...p, settled: false })),
    };
    expect(
      instalmentView(none, "Ordinateur", "compact", { current: CURRENT }).title,
    ).toBe("0 paiement sur 4");
    const one: InstalmentProgress = {
      ...ORDINATEUR,
      made: 1,
      paid: 30000,
      toPay: 90000,
      payments: ORDINATEUR.payments.map((p, i) => ({ ...p, settled: i < 1 })),
    };
    const view = instalmentView(one, "Ordinateur", "full", {
      current: CURRENT,
    });
    expect(view.title).toBe(`Ordinateur${NB}: 1 paiement sur 4`);
    expect(view.spoken).toBe(
      "Ordinateur, 1 paiement sur 4, déjà payé 300 euros, reste à payer 900 euros prévus, dernier paiement en février.",
    );
  });

  it("finished: _Terminé en février_, nothing left to pay", () => {
    const done: InstalmentProgress = {
      ...ORDINATEUR,
      made: 4,
      paid: 120000,
      toPay: 0,
      payments: ORDINATEUR.payments.map((p) => ({ ...p, settled: true })),
    };
    const view = instalmentView(done, "Ordinateur", "full", {
      current: m("2027-02"),
    });
    expect(view.title).toBe(`Ordinateur${NB}: 4 paiements sur 4`);
    expect(view.last).toBe("Terminé en février");
    expect(view.toPay).toBeNull();
    expect(view.finished).toBe(true);
    expect(view.spoken).toBe(
      "Ordinateur, 4 paiements sur 4, déjà payé 1200 euros, terminé en février.",
    );
  });

  it("an uneven last payment keeps its cents in pencil", () => {
    const view = instalmentView(
      {
        count: 4,
        made: 0,
        paid: 0,
        toPay: 89999,
        lastMonth: m("2027-04"),
        payments: [
          { month: m("2027-01"), amount: 22500, settled: false },
          { month: m("2027-02"), amount: 22500, settled: false },
          { month: m("2027-03"), amount: 22500, settled: false },
          { month: m("2027-04"), amount: 22499, settled: false },
        ],
      },
      "Ordinateur",
      "full",
      { current: CURRENT },
    );
    expect(view.paid).toBe(`Déjà payé 0,00${NB}€`);
    expect(view.toPay).toBe(`Reste à payer 899,99${NB}€`);
    expect(view.last).toBe("Dernier paiement en avril");
  });

  it("above 12 payments, a continuous bar", () => {
    const payments = Array.from({ length: 24 }, (_, i) => ({
      month: m(
        `${2026 + Math.floor((10 + i) / 12)}-${String(((10 + i) % 12) + 1).padStart(2, "0")}`,
      ),
      amount: 5000,
      settled: i < 2,
    }));
    const view = instalmentView(
      {
        count: 24,
        made: 2,
        paid: 10000,
        toPay: 110000,
        lastMonth: m("2028-10"),
        payments,
      },
      "Canapé",
      "full",
      { current: CURRENT },
    );
    expect(view.bar).toEqual({ kind: "continuous", made: 2, count: 24 });
    expect(view.last).toBe("Dernier paiement en octobre 2028");
  });
});

describe("instalmentPreview (plan.md § Instalment purchase)", () => {
  it("even payments: _4 paiements de 300 €, de novembre 2026 à février 2027_", () => {
    expect(
      instalmentPreview({ total: 120000, count: 4, firstMonth: m("2026-11") }),
    ).toBe(`4 paiements de 300${NB}€, de novembre 2026 à février 2027`);
    expect(
      instalmentPreview({ total: 120000, count: 4, firstMonth: m("2027-01") }),
    ).toBe(`4 paiements de 300${NB}€, de janvier à avril 2027`);
  });

  it("an uneven last payment: _4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027_", () => {
    expect(
      instalmentPreview({ total: 89999, count: 4, firstMonth: m("2027-01") }),
    ).toBe(
      `4 paiements${NB}: 3 de 225${NB}€ puis 224,99${NB}€, de janvier à avril 2027`,
    );
  });

  it("a split the ceil rule can't honour has no preview", () => {
    expect(
      instalmentPreview({ total: 200, count: 120, firstMonth: m("2027-01") }),
    ).toBeNull();
    expect(
      instalmentPreview({ total: 120000, firstMonth: m("2027-01") }),
    ).toBeNull();
  });

  it("_Chaque paiement_: the same sentences when they fit", () => {
    expect(
      instalmentPreview({
        total: 115000,
        payments: [30000, 30000, 30000, 25000],
        firstMonth: m("2027-01"),
      }),
    ).toBe(
      `4 paiements${NB}: 3 de 300${NB}€ puis 250${NB}€, de janvier à avril 2027`,
    );
    expect(
      instalmentPreview({
        total: 60000,
        payments: [30000, 30000],
        firstMonth: m("2027-01"),
      }),
    ).toBe(`2 paiements de 300${NB}€, de janvier à février 2027`);
  });

  it("_Chaque paiement_ with uneven amounts: the count and the months", () => {
    expect(
      instalmentPreview({
        total: 60000,
        payments: [10000, 20000, 30000],
        firstMonth: m("2027-01"),
      }),
    ).toBe("3 paiements, de janvier à mars 2027");
  });
});

describe("pendingRowView (pocket-components § Pending transfer row)", () => {
  const billets = pending(X.pendingTransfers.voyageBilletsDeTrain);

  it("Billets de train's repay on the seed", () => {
    expect(
      pendingRowView(
        billets,
        {
          pot: "Voyage",
          account: "Compte courant",
          expense: "Billets de train",
          forExpense: "Restaurant",
        },
        CURRENT,
      ),
    ).toEqual({
      title: "Virement à faire",
      heading: "Poche Voyage vers Compte courant",
      why: "Pour Restaurant, payé avec la poche · depuis le 1er déc.",
      direction: "De la poche Voyage vers le compte courant",
      age: "Depuis le 1er déc.",
      amount: `180${NB}€`,
      origin: "Billets de train",
      spoken:
        "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Restaurant, depuis le 1er décembre.",
      doneLabel: "C’est fait",
      ignoreLabel: "Ignorer",
      doneMessage: "Virement noté",
      deletedMessage: "Virement supprimé",
      ignoredMessage: "Virement ignoré. Restaurant compte dans novembre.",
      deleteNote: "La dépense comptera dans le budget de novembre.",
    });
  });

  it("the delete note names the expense's month", () => {
    expect(
      pendingRowView(
        { ...billets, sourceMonth: m("2026-12") },
        { pot: "Voyage", account: "Compte courant" },
        CURRENT,
      ).deleteNote,
    ).toBe("La dépense comptera dans le budget de décembre.");
    expect(
      pendingRowView(
        { ...billets, sourceMonth: m("2027-04") },
        { pot: "Voyage", account: "Compte courant" },
        CURRENT,
      ).deleteNote,
    ).toBe("La dépense comptera dans le budget d’avril.");
  });

  it("a leftover sent to a pot at close: _Du compte courant vers la poche Voyage_", () => {
    const reste = {
      ...pending(X.pendingTransfers.resteNovembre),
      doneAt: null,
      transferTransactionId: null,
    };
    const view = pendingRowView(
      reste,
      { pot: "Voyage", account: "Compte courant" },
      CURRENT,
    );
    expect(view.direction).toBe("Du compte courant vers la poche Voyage");
    expect(view.amount).toBe(`126,40${NB}€`);
    expect(view.origin).toBe("Créé par la clôture de novembre");
    expect(view.deleteNote).toBeNull();
    expect(
      pendingRowView(
        { ...reste, sourceMonth: m("2026-10") },
        { pot: "Voyage", account: "Compte courant" },
        CURRENT,
      ).origin,
    ).toBe("Créé par la clôture d’octobre");
  });

  it("other accounts: an article for a type's name, the bare name otherwise", () => {
    const names = (account: string) => ({ pot: "Voyage", account });
    expect(
      pendingRowView(billets, names("Boursorama"), CURRENT).direction,
    ).toBe("De la poche Voyage vers Boursorama");
    expect(
      pendingRowView(billets, names("Carte titres-restaurant"), CURRENT)
        .direction,
    ).toBe("De la poche Voyage vers la carte titres-restaurant");
    const toPot = {
      ...billets,
      kind: "leftoverToPot" as const,
      fromAccountId: A.especes,
      fromPotId: null,
      toAccountId: A.livretA,
      toPotId: P.voyage,
    };
    expect(pendingRowView(toPot, names("Espèces"), CURRENT).direction).toBe(
      "Des espèces vers la poche Voyage",
    );
    expect(pendingRowView(toPot, names("Boursorama"), CURRENT).direction).toBe(
      "De Boursorama vers la poche Voyage",
    );
    expect(pendingRowView(toPot, names("Ing"), CURRENT).direction).toBe(
      "D’Ing vers la poche Voyage",
    );
  });

  it("the age is the Paris date it was created", () => {
    expect(
      pendingRowView(
        { ...billets, createdAt: "2026-12-01T23:30:00.000Z" },
        { pot: "Voyage", account: "Compte courant" },
        CURRENT,
      ).age,
    ).toBe("Depuis le 2 déc.");
  });
});

describe("pendingRowView, round 2 (item 9: it reads well and can be ignored)", () => {
  const billets = pending(X.pendingTransfers.voyageBilletsDeTrain);
  const reste = {
    ...pending(X.pendingTransfers.resteNovembre),
    doneAt: null,
    transferTransactionId: null,
  };
  /** novembre's deficit covered by the Voyage pot (a Phase 5 close). */
  const couvrir: PendingTransfer = {
    ...billets,
    kind: "coverFromPot",
    amount: 5000,
    sourceTransactionId: null,
    sourceMonth: m("2026-11"),
    createdAt: "2026-12-05T09:00:00.000Z",
  };
  const names = { pot: "Voyage", account: "Compte courant" };

  it("the title is the direction, the account's name as it is", () => {
    expect(pendingRowView(billets, names, CURRENT).heading).toBe(
      "Poche Voyage vers Compte courant",
    );
    expect(pendingRowView(reste, names, CURRENT).heading).toBe(
      "Compte courant vers Poche Voyage",
    );
    expect(pendingRowView(couvrir, names, CURRENT).heading).toBe(
      "Poche Voyage vers Compte courant",
    );
    expect(
      pendingRowView(billets, { pot: "Voyage", account: "Boursorama" }, CURRENT)
        .heading,
    ).toBe("Poche Voyage vers Boursorama");
  });

  it("potRepay on the seed: Billets de train (its description), then its age", () => {
    const view = pendingRowView(
      billets,
      { ...names, forExpense: "Billets de train" },
      CURRENT,
    );
    expect(view.why).toBe(
      "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    );
    expect(view.ignoredMessage).toBe(
      "Virement ignoré. Billets de train compte dans novembre.",
    );
    expect(view.spoken).toBe(
      "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre.",
    );
  });

  it("pendingExpenseName: the name, else the description, else the line, else none", () => {
    const tx = (name: string | null, description: string | null) => ({
      name,
      description,
    });
    expect(pendingExpenseName(tx("Pizza", "Chez Luigi"), "Sorties")).toBe(
      "Pizza",
    );
    expect(pendingExpenseName(tx(null, "Billets de train"), "Voyage")).toBe(
      "Billets de train",
    );
    expect(pendingExpenseName(tx(null, null), "Sorties")).toBe("Sorties");
    expect(pendingExpenseName(tx("", ""), "Sorties")).toBe("Sorties");
    expect(pendingExpenseName(tx(null, null), null)).toBeNull();
    expect(pendingExpenseName(undefined, "Sorties")).toBeNull();
  });

  it("potRepay: the snackbar names the month the expense counts in", () => {
    const named = { ...names, forExpense: "Restaurant" };
    expect(
      pendingRowView({ ...billets, sourceMonth: m("2026-12") }, named, CURRENT)
        .ignoredMessage,
    ).toBe("Virement ignoré. Restaurant compte dans décembre.");
    expect(
      pendingRowView({ ...billets, sourceMonth: m("2025-11") }, named, CURRENT)
        .ignoredMessage,
    ).toBe("Virement ignoré. Restaurant compte dans novembre 2025.");
  });

  it("potRepay with no name, description or line: the why is its age, the snackbar says Hors plan", () => {
    const view = pendingRowView(billets, names, CURRENT);
    expect(view.why).toBe("Depuis le 1er déc.");
    expect(view.ignoredMessage).toBe(
      "Virement ignoré. Hors plan compte dans novembre.",
    );
    expect(view.spoken).toBe(
      "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, depuis le 1er décembre.",
    );
    expect(
      pendingRowView(billets, { ...names, forExpense: "" }, CURRENT).why,
    ).toBe("Depuis le 1er déc.");
    expect(
      pendingRowView({ ...billets, sourceMonth: null }, names, CURRENT)
        .ignoredMessage,
    ).toBe("Virement ignoré.");
  });

  it("leftoverToPot: _Reste de novembre, mis de côté à la clôture_; the money stays on the account", () => {
    const view = pendingRowView(reste, names, CURRENT);
    expect(view.why).toBe(
      "Reste de novembre, mis de côté à la clôture · depuis le 5 déc.",
    );
    expect(view.ignoredMessage).toBe(
      `Virement ignoré. Les 126,40${NB}€ restent sur le compte courant.`,
    );
    expect(view.spoken).toBe(
      "Virement à faire, 126 euros 40 prévus, du compte courant vers la poche Voyage, reste de novembre, mis de côté à la clôture, depuis le 5 décembre.",
    );
    expect(
      pendingRowView(
        { ...reste, sourceMonth: m("2026-10"), amount: 18000 },
        { pot: "Voyage", account: "Boursorama" },
        CURRENT,
      ),
    ).toMatchObject({
      why: "Reste d’octobre, mis de côté à la clôture · depuis le 5 déc.",
      ignoredMessage: `Virement ignoré. Les 180${NB}€ restent sur Boursorama.`,
    });
  });

  it("coverFromPot: _Pour couvrir novembre_; the pot keeps its money", () => {
    const view = pendingRowView(couvrir, names, CURRENT);
    expect(view.why).toBe("Pour couvrir novembre · depuis le 5 déc.");
    expect(view.ignoredMessage).toBe(
      `Virement ignoré. La poche Voyage garde ses 50${NB}€.`,
    );
    expect(view.spoken).toBe(
      "Virement à faire, 50 euros prévus, de la poche Voyage vers le compte courant, pour couvrir novembre, depuis le 5 décembre.",
    );
    expect(
      pendingRowView({ ...couvrir, sourceMonth: m("2026-04") }, names, CURRENT)
        .why,
    ).toBe("Pour couvrir avril · depuis le 5 déc.");
  });

  it("a close's transfer with no month: its age alone", () => {
    expect(
      pendingRowView({ ...couvrir, sourceMonth: null }, names, CURRENT).why,
    ).toBe("Depuis le 5 déc.");
    expect(
      pendingRowView({ ...reste, sourceMonth: null }, names, CURRENT).spoken,
    ).toBe(
      "Virement à faire, 126 euros 40 prévus, du compte courant vers la poche Voyage, depuis le 5 décembre.",
    );
  });

  it("_Ignorer_ is in the copy", () => {
    expect(ACCOUNTS_COPY.ignore).toBe("Ignorer");
  });
});

describe("potPaymentLine (patterns § Paid from a pot)", () => {
  it("covered in full: _180 € à reprendre de la poche Voyage_ (pencil)", () => {
    expect(
      potPaymentLine({ fromPot: 18000, fromBudget: 0 }, "Voyage", 162000),
    ).toEqual({
      text: `180${NB}€ à reprendre de la poche Voyage`,
      tone: "pencil",
      spoken: "180 euros à reprendre de la poche Voyage",
    });
  });

  it("the shortfall sentence, information not an error", () => {
    expect(
      potPaymentLine(
        { fromPot: 11668, fromBudget: 3332 },
        "Provision assurance auto",
        11668,
      ),
    ).toEqual({
      text: `La poche Provision assurance auto contient 116,68${NB}€. Les 33,32${NB}€ restants comptent dans ce mois.`,
      tone: "info",
      spoken:
        "La poche Provision assurance auto contient 116 euros 68. Les 33 euros 32 restants comptent dans ce mois.",
    });
    expect(
      potPaymentLine({ fromPot: 18000, fromBudget: 7000 }, "Voyage", 18000)
        ?.text,
    ).toBe(
      `La poche Voyage contient 180,00${NB}€. Les 70,00${NB}€ restants comptent dans ce mois.`,
    );
  });

  it("nothing typed yet: no line", () => {
    expect(
      potPaymentLine({ fromPot: 0, fromBudget: 0 }, "Voyage", 162000),
    ).toBeNull();
  });

  it("potOverdrawnError: _La poche Provision assurance auto contient 116,68 €._", () => {
    expect(potOverdrawnError("Provision assurance auto", 11668)).toBe(
      `La poche Provision assurance auto contient 116,68${NB}€.`,
    );
  });
});

describe("set-aside (plan.md § Set-aside)", () => {
  const request = {
    billName: "Assurance auto",
    billAmount: 35000,
    billMonth: m("2027-07"),
    monthlyAmount: 2917,
    fromMonth: m("2026-08"),
    pot: {
      newPot: {
        accountId: A.livretA,
        name: "Provision assurance auto",
        icon: "directions_car",
        startingBalance: 0,
        targetAmount: 35000,
        targetMonth: m("2027-07"),
      },
    },
  };

  it("_Pocket crée :_ the bill, the savings line and the new pot", () => {
    expect(setAsideSummary(request, "Provision assurance auto")).toEqual({
      title: `Pocket crée${NB}:`,
      lines: [
        `la dépense Assurance auto, 350${NB}€ en juillet, payée par la poche${NN};`,
        `la ligne d’épargne Provision assurance auto, 29,17${NB}€ par mois${NN};`,
        "la poche Provision assurance auto.",
      ],
    });
  });

  it("an existing pot isn't created again", () => {
    expect(
      setAsideSummary({ ...request, pot: { potId: P.provision } }, "Voyage")
        .lines,
    ).toEqual([
      `la dépense Assurance auto, 350${NB}€ en juillet, payée par la poche${NN};`,
      `la ligne d’épargne Voyage, 29,17${NB}€ par mois.`,
    ]);
  });

  it("a bill a year or more away names its year", () => {
    expect(
      setAsideSummary(
        { ...request, billMonth: m("2027-09") },
        "Provision assurance auto",
      ).lines[0],
    ).toBe(
      `la dépense Assurance auto, 350${NB}€ en septembre 2027, payée par la poche${NN};`,
    );
  });

  it("the catch-up: _Pour être prêt en juillet : 50 € par mois pendant 7 mois_", () => {
    const proposal: SetAsideProposal = {
      cycleMonths: 12,
      cycle: 2917,
      catchUp: { months: 7, monthly: 5000 },
    };
    expect(setAsideCatchUpText(proposal, m("2027-07"))).toBe(
      `Pour être prêt en juillet${NB}: 50${NB}€ par mois pendant 7 mois`,
    );
    expect(
      setAsideCatchUpText({ ...proposal, catchUp: null }, m("2027-07")),
    ).toBeNull();
  });
});

describe("pots holding more than the account (accounts.md, audit item 14)", () => {
  it("a sentence, the excess unsigned; spoken in words", () => {
    expect(ACCOUNTS_COPY.potsOver(2000)).toBe(
      `Les poches dépassent le solde de 20${NB}€.`,
    );
    expect(ACCOUNTS_COPY.potsOverSpoken(2000)).toBe(
      "Les poches dépassent le solde de 20 euros.",
    );
    expect(ACCOUNTS_COPY.potsOverSpoken(12050)).toBe(
      "Les poches dépassent le solde de 120 euros 50.",
    );
  });
});

describe("correct balance (accounts.md § Correct balance)", () => {
  it("a gap: _Ajustement de −12,40 €_, _Corriger le solde_", () => {
    expect(correctPreview(148235, 146995)).toEqual({
      gap: -1240,
      adjustment: `Ajustement de ${MINUS}12,40${NB}€`,
      button: "Corriger le solde",
      helper: "Ne compte pas dans le budget.",
    });
    expect(correctPreview(100, 412).adjustment).toBe(
      `Ajustement de +3,12${NB}€`,
    );
  });

  it("the same balance: _C’est le même solde_, no adjustment", () => {
    expect(correctPreview(148235, 148235)).toEqual({
      gap: 0,
      adjustment: null,
      button: "C’est le même solde",
      helper: "Ne compte pas dans le budget.",
    });
  });

  it("the snackbar: _Solde corrigé : ajustement de −12,40 €_", () => {
    expect(correctedMessage(-1240)).toBe(
      `Solde corrigé${NB}: ajustement de ${MINUS}12,40${NB}€`,
    );
  });

  it("the sheet's labels", () => {
    expect(ACCOUNTS_COPY.correct).toEqual({
      title: "Corriger le solde",
      loanTitle: "Corriger le reste à payer",
      pocketBalance: "Solde dans Pocket",
      bankBalance: "Solde affiché par ta banque",
      loanBankBalance: "Reste à payer affiché par ta banque",
    });
  });
});

describe("comptesBadge (system-components § Badges)", () => {
  const billets = pending(X.pendingTransfers.voyageBilletsDeTrain);

  it("counts the live undone transfers: the seed has one", () => {
    expect(comptesBadge(W.pendingTransfers)).toEqual({
      count: 1,
      label: "1",
      spoken: "Comptes, 1 virement à faire",
    });
  });

  it("several, deleted and done ones left out, 9+ above 9", () => {
    const two = [billets, { ...billets, id: X.pendingTransfers.resteNovembre }];
    expect(comptesBadge(two).spoken).toBe("Comptes, 2 virements à faire");
    expect(
      comptesBadge([
        ...two,
        { ...billets, deletedAt: "2026-12-09T10:00:00.000Z" },
        { ...billets, doneAt: "2026-12-09T10:00:00.000Z" },
      ]).count,
    ).toBe(2);
    const ten = Array.from({ length: 10 }, () => billets);
    expect(comptesBadge(ten)).toEqual({
      count: 10,
      label: "9+",
      spoken: "Comptes, 10 virements à faire",
    });
  });

  it("none: no badge", () => {
    expect(comptesBadge([])).toEqual({ count: 0, label: null, spoken: null });
  });
});

describe("pendingTransfersKey (the banner's ✕ until the set changes)", () => {
  const billets = pending(X.pendingTransfers.voyageBilletsDeTrain);
  const other = { ...billets, id: X.pendingTransfers.resteNovembre };

  it("the same live undone set gives the same key, in any order", () => {
    expect(pendingTransfersKey([billets, other])).toBe(
      pendingTransfersKey([other, billets]),
    );
    expect(
      pendingTransfersKey([
        billets,
        { ...other, doneAt: "2026-12-09T10:00:00.000Z" },
      ]),
    ).toBe(pendingTransfersKey([billets]));
  });

  it("changes when one is added or its amount changes", () => {
    expect(pendingTransfersKey([billets])).not.toBe(
      pendingTransfersKey([billets, other]),
    );
    expect(pendingTransfersKey([billets])).not.toBe(
      pendingTransfersKey([{ ...billets, amount: 15000 }]),
    );
  });
});

describe("bannerFor, pending transfers (home.md § Banners)", () => {
  const none = {
    syncFailed: 0,
    monthToClose: null,
    checkIn: null,
    pendingTransfers: [],
  };
  const pots = W.pots.map((p) => ({ id: p.id, name: p.name }));
  const billets = pending(X.pendingTransfers.voyageBilletsDeTrain);
  const reste = {
    ...pending(X.pendingTransfers.resteNovembre),
    doneAt: null,
    transferTransactionId: null,
  };

  it("the seed: _180 € à reprendre de la poche Voyage_", () => {
    expect(
      bannerFor({ ...none, pendingTransfers: W.pendingTransfers, pots }),
    ).toEqual({
      kind: "pendingTransfers",
      icon: "pending",
      headline: `180${NB}€ à reprendre de la poche Voyage`,
      supporting: null,
      action: "Voir",
      actionLabel: "Voir",
      pending: {
        one: billets,
        total: null,
        spoken: `180${NB}€ à reprendre de la poche Voyage`,
      },
    });
  });

  it("several: _2 virements à faire_", () => {
    expect(
      bannerFor({ ...none, pendingTransfers: [billets, reste], pots })
        ?.headline,
    ).toBe("2 virements à faire");
  });

  it("one from a month close names its pot too (owner round 2, item 9)", () => {
    expect(
      bannerFor({ ...none, pendingTransfers: [reste], pots })?.headline,
    ).toBe(`126,40${NB}€ à mettre dans la poche Voyage`);
  });

  it("a pot it can't name: _1 virement à faire_", () => {
    expect(bannerFor({ ...none, pendingTransfers: [billets] })?.headline).toBe(
      "1 virement à faire",
    );
  });

  it("done or deleted transfers don't show", () => {
    expect(
      bannerFor({
        ...none,
        pendingTransfers: [
          { ...billets, doneAt: "2026-12-09T10:00:00.000Z" },
          { ...reste, deletedAt: "2026-12-09T10:00:00.000Z" },
        ],
        pots,
      }),
    ).toBeNull();
  });
});

describe("a pot nested under its account (pocket-components § Account row, Nested pots)", () => {
  const voyage = potTileView(
    pot(P.voyage, 180000, 18000),
    VOYAGE_PACE,
    "Livret A",
    {
      current: CURRENT,
    },
  );

  it("puts the account after the pot's name, then the tile's label", () => {
    expect(nestedPotSpoken(voyage)).toBe(
      `Poche Voyage, dans Livret A${voyage.spoken.slice("Poche Voyage".length)}`,
    );
    expect(nestedPotSpoken(voyage)).toMatch(
      /^Poche Voyage, dans Livret A, 1800 euros/,
    );
  });

  it("keeps the tile's label when the pot has no account name", () => {
    const loose = { ...voyage, account: "" };
    expect(nestedPotSpoken(loose)).toBe(voyage.spoken);
  });

  it("_Non attribué_ spoken", () => {
    expect(unassignedSpoken(20332)).toBe("Non attribué, 203 euros 32.");
    expect(unassignedSpoken(-5000)).toBe("Non attribué, moins 50 euros.");
  });
});
