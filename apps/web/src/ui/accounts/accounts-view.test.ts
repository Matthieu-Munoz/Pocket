// Comptes on the seed (phase 4 plan, Seed figures; accounts.md): the
// sections in order, each row's words, and the details' facts.
import type { Cents, Id } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  type AccountsData,
  accountDetail,
  comptesView,
  loanDetail,
  pendingNames,
  potDetail,
  selectionHref,
  unassignedOf,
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
    // Round 2, item 9: source → destination, the direction as the title.
    expect(item?.target).toEqual({ kind: "account", account: "current" });
    expect(item?.view.heading).toBe("Poche Voyage vers Compte courant");
    expect(item?.view.why).toBe(
      "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    );
  });

  it("a close's leftover into a pot: the account's avatar, then the pot's", () => {
    const [seedRow] = data.pending;
    if (!seedRow) throw new Error("no pending transfer");
    const reste = {
      ...seedRow,
      id: "reste" as Id,
      kind: "leftoverToPot" as const,
      fromAccountId: X.accounts.compteCourant,
      fromPotId: null,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.voyage,
      sourceTransactionId: null,
    };
    const [item] = comptesView({ ...data, pending: [reste] }).pending;
    expect(item?.avatar).toEqual({ kind: "account", account: "current" });
    expect(item?.target).toMatchObject({ kind: "pot" });
    expect(item?.view.heading).toBe("Compte courant vers Poche Voyage");
  });

  it("lists the accounts without loans, the default first, Livret A's three pots", () => {
    expect(view.accounts.map((a) => a.account.name)).toEqual([
      "Compte courant",
      "Livret A",
      "Carte titres-restaurant",
      "Espèces",
    ]);
    // The type isn't said again when it's the name (S8).
    expect(view.accounts[0]?.view.meta).toBe("par défaut");
    expect(view.accounts[2]?.view.meta).toBeNull();
    expect(view.accounts[1]?.view.meta).toBe("Compte épargne, 3 poches");
    expect(plain(view.accounts[1]?.view.balance)).toBe("6 200,00 €");
  });

  it("nests the pots under Livret A, in its order, closed by Non attribué (A1)", () => {
    const [courant, livret, titres, especes] = view.accounts;
    expect(livret?.pots.map((p) => p.pot.name)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    expect(livret?.unassigned?.amount).toBe(20332);
    // The parts add up to the account: 1 800 + 4 080 + 116,68 + 203,32.
    const parts =
      (livret?.pots ?? []).reduce((sum, p) => sum + p.pot.balance, 0) +
      (livret?.unassigned?.amount ?? 0);
    expect(parts).toBe(livret?.account.balance);
    expect(parts).toBe(620000);
    // No pot: no nested rows, no Non attribué.
    for (const item of [courant, titres, especes]) {
      expect(item?.pots).toEqual([]);
      expect(item?.unassigned).toBeNull();
    }
  });

  it("speaks a nested pot with its account, then Non attribué", () => {
    const livret = view.accounts[1];
    expect(livret?.pots[0]?.nestedSpoken).toBe(
      "Poche Voyage, dans Livret A, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre.",
    );
    expect(livret?.unassigned?.spoken).toBe("Non attribué, 203 euros 32.");
  });

  it("no Non attribué when the pots hold the whole account", () => {
    const full = comptesView({
      ...data,
      accounts: data.accounts.map((a) =>
        a.id === X.accounts.livretA ? { ...a, balance: 599668 } : a,
      ),
    });
    expect(full.accounts[1]?.unassigned).toBeNull();
    expect(full.accounts[1]?.pots).toHaveLength(3);
  });

  it("no pots: the empty state goes under the first savings account", () => {
    const none = comptesView({ ...data, pots: [] });
    expect(none.hasPots).toBe(false);
    expect(none.emptyPotsUnder).toBe(X.accounts.livretA);
    expect(view.hasPots).toBe(true);
    expect(view.emptyPotsUnder).toBeNull();
    const noSavings = comptesView({
      ...data,
      pots: [],
      accounts: data.accounts.filter((a) => a.kind !== "savings"),
    });
    expect(noSavings.emptyPotsUnder).toBeNull();
    expect(noSavings.canCreatePot).toBe(false);
  });

  it("shows the pots with their target, pace and owed back", () => {
    const [voyage, epargne, provision] = view.accounts[1]?.pots ?? [];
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
      "116,68 € sur 350 € (objectif juillet)",
    );
    expect(plain(provision?.view.projection?.text)).toBe("29,17 € par mois");
    expect(voyage?.href).toBe(`/accounts/pots/${X.pots.voyage}`);
  });

  it("shows both loans, then Ordinateur's instalments, under Prêts", () => {
    expect(view.hasLoans).toBe(true);
    const [auto, etudiant] = view.loans;
    expect(plain(auto?.view.remaining)).toBe("3 240,00 €");
    expect(plain(auto?.view.meta)).toBe("216 € par mois");
    expect(auto?.view.count).toBe("Encore 15 paiements, jusqu’en mars 2028");
    expect(plain(etudiant?.view.remaining)).toBe("1 235,00 €");
    expect(plain(etudiant?.view.meta)).toBe("95 € par mois");
    expect(etudiant?.view.count).toBe(
      "Encore 13 paiements, jusqu’en décembre 2027",
    );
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
      forExpense: "Billets de train",
    });
  });

  it("the why's name (round 2, item 9): the name, else the description, else the line, else none", () => {
    const [p] = data.pending;
    if (!p?.sourceTransactionId) throw new Error("no pending transfer");
    const id = p.sourceTransactionId;
    const named = (expense: AccountsData["expenses"][Id]) =>
      pendingNames(p, { ...data, expenses: { [id]: expense } }).forExpense;
    const L = X.lines;
    expect(
      named({ description: "Resto", lineId: L.sorties, name: "Pharmacie" }),
    ).toBe("Pharmacie");
    expect(named({ description: "Resto", lineId: L.sorties, name: null })).toBe(
      "Resto",
    );
    expect(named({ description: null, lineId: L.sorties, name: null })).toBe(
      "Sorties",
    );
    expect(named({ description: null, lineId: null, name: null })).toBeNull();
    expect(pendingNames(p, { ...data, expenses: {} }).forExpense).toBeNull();
  });

  it("an expense with no description: its line, else its own name, else Hors plan", () => {
    const [p] = data.pending;
    if (!p?.sourceTransactionId) throw new Error("no pending transfer");
    const id = p.sourceTransactionId;
    const named = (expense: AccountsData["expenses"][Id]) =>
      pendingNames(p, { ...data, expenses: { [id]: expense } }).expense;
    const L = X.lines;
    expect(
      named({ description: null, lineId: L.sorties, name: "Pharmacie" }),
    ).toBe("Sorties");
    expect(named({ description: null, lineId: null, name: "Pharmacie" })).toBe(
      "Pharmacie",
    );
    expect(named({ description: null, lineId: null, name: null })).toBe(
      "Hors plan",
    );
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
    // Its transfer is in the list; the detail says what is owed (A2).
    expect(plain(detail?.item.view.owedNote)).toBe("dont 180 € à reprendre");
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

  it("a line past its last month is in neither list, as on the phone", () => {
    const ending = (endMonth: string) => {
      const ended = {
        ...data,
        lines: data.lines.map((l) =>
          l.id === X.lines.voyage || l.paidFromPotId === X.pots.provision
            ? { ...l, endMonth: endMonth as never }
            : l,
        ),
      };
      return [
        potDetail(ended, X.pots.voyage)?.fedBy.length,
        potDetail(ended, X.pots.provision)?.pays.length,
      ];
    };
    expect(data.current).toBe("2026-12");
    expect(ending("2026-12")).toEqual([1, 1]);
    expect(ending("2026-11")).toEqual([0, 0]);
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

// accounts.md § Pots holding more than the account (Phase 7, audit item
// 14): no negative figure, the sentence with the excess, unsigned.
describe("unassignedOf: pots holding more than the account", () => {
  it("is the sentence, no amount", () => {
    const u = unassignedOf({ balance: 100000 as Cents }, [
      { balance: 60000 as Cents },
      { balance: 42000 as Cents },
    ]);
    expect(u?.excess?.replace(/[  ]/g, " ")).toBe(
      "Les poches dépassent le solde de 20 €.",
    );
    expect(u?.spoken).toBe("Les poches dépassent le solde de 20 euros.");
  });

  it("money outside the pots stays Non attribué with its figure", () => {
    const u = unassignedOf({ balance: 100000 as Cents }, [
      { balance: 60000 as Cents },
    ]);
    expect(u?.excess).toBeNull();
    expect(u?.amount).toBe(40000);
  });
});
