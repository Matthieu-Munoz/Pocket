// Comptes on the seed (phase 4 plan, Seed figures; accounts.md): the
// sections in order, each row's words, and the details' facts.
import {
  type Account,
  buildMonthInput,
  type Cents,
  type Id,
  type IsoDate,
  type Line,
  loanRowView,
  type MonthKey,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  accountDetail,
  comptesLoanProgress,
  comptesView,
  loanDetail,
  pendingNames,
  potDetail,
  selectionHref,
} from "./accounts-view";
import { seedAccountsData } from "./seed-data";

/** Playwright and the DOM read U+00A0 and U+202F as spaces: compare that way. */
const plain = (s: string | null | undefined) => (s ?? "").replace(/[  ]/g, " ");

const data = seedAccountsData();
const view = comptesView(data);

describe("comptesView (accounts.md § Android layout, § Web layout)", () => {
  it("lists the one pending transfer first: Billets de train, 180 € from Voyage", () => {
    expect(view.pending).toHaveLength(1);
    const [item] = view.pending;
    expect(plain(item?.view.amount)).toBe("180 €");
    expect(item?.view.direction).toBe(
      "De la poche Voyage vers le compte courant",
    );
    expect(item?.view.age).toBe("Depuis le 1er déc.");
    expect(item?.view.origin).toBe("Billets de train");
    expect(item?.avatar).toMatchObject({ kind: "pot" });
  });

  it("lists the accounts without loans, the default first, Livret A's three pots", () => {
    expect(view.accounts.map((a) => a.account.name)).toEqual([
      "Compte courant",
      "Livret A",
      "Carte titres-restaurant",
      "Espèces",
    ]);
    expect(view.accounts[0]?.view.meta).toBe("Compte courant, par défaut");
    expect(view.accounts[1]?.view.meta).toBe("Compte épargne, 3 poches");
    expect(plain(view.accounts[1]?.view.balance)).toBe("6 200,00 €");
  });

  it("shows the pots with their target, pace and owed back", () => {
    const [voyage, epargne, provision] = view.pots;
    expect(plain(voyage?.view.balance)).toBe("1 800,00 €");
    expect(plain(voyage?.view.target)).toBe(
      "1 800,00 € sur 3 000 € (objectif juin)",
    );
    expect(plain(voyage?.view.projection?.text)).toBe(
      "200 € par mois, à ce rythme 2 820 € en juin",
    );
    expect(plain(voyage?.view.pending)).toBe("180 € à reprendre");
    expect(voyage?.view.available).toBe(162000);
    expect(plain(epargne?.view.balance)).toBe("4 080,00 €");
    expect(epargne?.view.bar).toBeNull();
    expect(plain(provision?.view.target)).toBe(
      "116,68 € sur 350 € (prélevé en juillet)",
    );
    expect(plain(provision?.view.projection?.text)).toBe("29,17 € par mois");
    expect(voyage?.href).toBe(`/accounts/pots/${X.pots.voyage}`);
  });

  it("shows both loans, then Ordinateur's instalments, under Prêts", () => {
    expect(view.hasLoans).toBe(true);
    const [auto, etudiant] = view.loans;
    expect(plain(auto?.view.remaining)).toBe("3 240,00 €");
    expect(plain(auto?.view.meta)).toBe("216 € par mois, fin en mars 2028");
    expect(auto?.view.count).toBe("33 paiements sur 48");
    expect(plain(etudiant?.view.remaining)).toBe("1 235,00 €");
    expect(plain(etudiant?.view.meta)).toBe(
      "95 € par mois, fin en décembre 2027",
    );
    expect(etudiant?.view.count).toBe("23 paiements sur 36");
    const [ordinateur] = view.instalments;
    expect(plain(ordinateur?.view.title)).toBe(
      "Ordinateur : 2 paiements sur 4",
    );
    expect(plain(ordinateur?.view.paid)).toBe("Déjà payé 600,00 €");
    expect(plain(ordinateur?.view.toPay)).toBe("Reste à payer 600 €");
    expect(ordinateur?.view.last).toBe("Dernier paiement en février");
  });

  it("takes the pending list it is given (C’est fait collapses the row)", () => {
    expect(comptesView(data, []).pending).toEqual([]);
  });

  it("hides Prêts without a loan", () => {
    const noLoans = comptesView({
      ...data,
      accounts: data.accounts.filter((a) => a.kind !== "loan"),
    });
    expect(noLoans.hasLoans).toBe(false);
    expect(noLoans.loans).toEqual([]);
  });
});

describe("pendingNames", () => {
  it("names the pot, the other side and the expense", () => {
    const [p] = data.pending;
    if (!p) throw new Error("no pending transfer");
    expect(pendingNames(p, data)).toEqual({
      pot: "Voyage",
      account: "Compte courant",
      expense: "Billets de train",
    });
  });
});

describe("details (accounts.md § Account detail, § Pot detail, § Loan detail)", () => {
  it("Livret A: its pots and Non attribué 203,32 €", () => {
    const detail = accountDetail(data, X.accounts.livretA);
    expect(detail?.kind).toBe("Compte épargne");
    expect(detail?.inside?.pots.map((p) => p.pot.name)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    expect(detail?.inside?.unassigned).toBe(20332);
    expect(plain(detail?.inside?.pots[0]?.view.owedNote)).toBe(
      "dont 180 € à reprendre",
    );
  });

  it("Compte courant: no pots section", () => {
    expect(accountDetail(data, X.accounts.compteCourant)?.inside).toBeNull();
  });

  it("a loan is not an account detail", () => {
    expect(accountDetail(data, X.accounts.pretAuto)).toBeNull();
  });

  it("Voyage: the fact, its pending transfer, fed by Épargne Voyage", () => {
    const detail = potDetail(data, X.pots.voyage);
    expect(plain(detail?.item.view.fact?.text)).toBe(
      "Pour juin, il faudrait 230 € par mois",
    );
    expect(detail?.pending).toHaveLength(1);
    expect(detail?.fedBy.map((f) => plain(f.amount))).toEqual([
      "200 € par mois",
    ]);
    expect(detail?.savingsLineId).toBe(X.lines.voyage);
    expect(detail?.pays).toEqual([]);
  });

  it("Provision: Sert à payer Assurance auto, 350 € en juillet", () => {
    const detail = potDetail(data, X.pots.provision);
    expect(detail?.pays.map((p) => plain(p.text))).toEqual([
      "Assurance auto, 350 € en juillet",
    ]);
  });

  it("Prêt auto: Mensualité, Fin, Restants", () => {
    const detail = loanDetail(data, X.accounts.pretAuto);
    expect(
      detail?.item.view.rows.map((r) => `${r.label}: ${plain(r.value)}`),
    ).toEqual([
      "Mensualité: 216 € le 10",
      "Fin: Mars 2028",
      "Restants: 15 paiements",
    ]);
    expect(detail?.lineId).toBe(X.lines.pretAuto);
    expect(detail?.item.view.mismatch).toBeNull();
  });

  it("routes each detail", () => {
    expect(selectionHref({ kind: "account", id: X.accounts.livretA })).toBe(
      `/accounts/${X.accounts.livretA}`,
    );
    expect(selectionHref({ kind: "loan", id: X.accounts.pretAuto })).toBe(
      `/accounts/loans/${X.accounts.pretAuto}`,
    );
  });
});

describe("a loan added from Comptes after setup (pocket-components § Loan row)", () => {
  // Today 2026-12-10, months from 2026-07: + Ajouter > Prêt with 100 000 €
  // left, 800 € a month on the 5th, until December 2040. The dialog's line
  // starts in the current month, where Pocket learnt of the loan: its start
  // is unknown, as setup's lines in the first budget month.
  const auto = W.accounts.find((a) => a.id === X.accounts.pretAuto) as Account;
  const autoLine = W.lines.find((l) => l.id === X.lines.pretAuto) as Line;
  const loan: Account = {
    ...auto,
    id: "0000e2e4-0000-4000-8000-0000000000a1" as Id,
    name: "Prêt immo",
    startingBalance: 10_000_000 as Cents,
    startingDate: "2026-12-10" as IsoDate,
    sortOrder: 9,
  };
  const line: Line = {
    ...autoLine,
    id: "0000e2e4-0000-4000-8000-0000000000a2" as Id,
    name: "Prêt immo",
    amount: 80000 as Cents,
    dueDay: 5,
    startMonth: "2026-12" as MonthKey,
    endMonth: "2040-12" as MonthKey,
    loanAccountId: loan.id,
  };
  const withBalance = { ...loan, balance: 10_000_000 as Cents };
  const inputWith = (l: Line) =>
    buildMonthInput(
      { ...W, accounts: [...W.accounts, loan], lines: [...W.lines, l] },
      "2026-12" as MonthKey,
    );

  it("hides the bar and counts only the payments left", () => {
    const progress = comptesLoanProgress(withBalance, inputWith(line));
    expect([progress.made, progress.total]).toEqual([null, null]);
    expect(progress.remainingPayments).toBe(125);
    const row = loanRowView(withBalance, progress, "2026-12" as MonthKey);
    expect(row.bar).toBeNull();
    expect(row.count).toBe("125 paiements restants");
  });

  it("keeps the seed's known starts: 33 paiements sur 48", () => {
    const progress = comptesLoanProgress(
      { ...auto, balance: 345600 as Cents },
      buildMonthInput(W, "2026-12" as MonthKey),
    );
    expect([progress.made, progress.total]).toEqual([33, 48]);
  });

  it("knows a start set in the past (Plan's line editor)", () => {
    const past = { ...line, startMonth: "2025-03" as MonthKey };
    const progress = comptesLoanProgress(withBalance, inputWith(past));
    expect(progress.total).toBe(190);
  });
});
