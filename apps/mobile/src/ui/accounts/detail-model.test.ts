import type { BootstrapResponse } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { accountsFrom } from "@/data/accounts-data";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import {
  accountDetail,
  type HistoryDay,
  loanDetail,
  potDetail,
} from "./detail-model";

// The account, pot and loan details (accounts.md § Account detail, § Pot
// detail, § Loan detail) on the seed, Thursday 10 December 2026.
const TODAY = date("2026-12-10");
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

function local(change?: (b: BootstrapResponse) => void): LocalData {
  const b = bootstrapFixture();
  change?.(b);
  return applyQueue(b, emptyQueue());
}
const accounts = (data: LocalData) => accountsFrom(data, true);

/** A history row as the screen reads it: day, primary, amount. */
function rows(history: HistoryDay[] | undefined) {
  return (history ?? []).flatMap((day) =>
    day.rows.map((r) => ({
      day: day.label,
      primary: r.text.primary,
      cents: r.text.amount.cents,
      sign: r.text.amount.sign,
    })),
  );
}

describe("accountDetail", () => {
  it("Livret A: its balance, _Dans ce compte_ with _Non attribué_", () => {
    const data = local();
    const d = accountDetail(data, accounts(data), ids.accounts.livretA, TODAY);
    if (!d) throw new Error("found");
    expect(d.account.balance).toBe(620000);
    expect(d.kindLabel).toBe("Compte épargne");
    expect(d.checked).toBeNull();
    expect(
      d.inAccount?.pots.map((p) => [p.name, p.balance, plain(p.owedNote)]),
    ).toEqual([
      ["Voyage", 180000, "dont 180 € à reprendre"],
      ["Épargne générale", 408000, null],
      ["Provision assurance auto", 11668, null],
    ]);
    expect(d.inAccount?.unassigned).toBe(20332);
  });

  it("Livret A's history: transfers in, signed +, _Virement depuis Compte courant_", () => {
    const data = local();
    const d = accountDetail(data, accounts(data), ids.accounts.livretA, TODAY);
    const all = rows(d?.history);
    expect(all).toContainEqual({
      day: "Lundi 7 décembre",
      primary: "Virement depuis Compte courant",
      cents: 12640,
      sign: "ledger",
    });
    expect(all).toContainEqual({
      day: "Samedi 5 décembre",
      primary: "Virement depuis Compte courant",
      cents: 20000,
      sign: "ledger",
    });
  });

  it("Compte courant: no _Dans ce compte_; an expense is −, a transfer out −", () => {
    const data = local();
    const d = accountDetail(
      data,
      accounts(data),
      ids.accounts.compteCourant,
      TODAY,
    );
    expect(d?.inAccount).toBeNull();
    const all = rows(d?.history);
    const billets = all.find((r) => r.cents === -18000);
    expect(billets?.sign).toBe("ledger");
    expect(all.some((r) => r.cents === -20000)).toBe(true);
  });

  it("_Vérifié le 10 déc._ once checked", () => {
    const data = local((b) => {
      b.accounts = b.accounts.map((a) =>
        a.id === ids.accounts.compteCourant
          ? { ...a, checkedOn: date("2026-12-10") }
          : a,
      );
    });
    const d = accountDetail(
      data,
      accounts(data),
      ids.accounts.compteCourant,
      TODAY,
    );
    expect(plain(d?.checked)).toBe("Vérifié le 10 déc.");
  });

  it("an unknown or archived account: null", () => {
    const data = local();
    expect(
      accountDetail(data, accounts(data), ids.pots.voyage, TODAY),
    ).toBeNull();
  });
});

describe("potDetail", () => {
  it("Voyage: the fact, its pending transfer, _Alimentée par_", () => {
    const data = local();
    const d = potDetail(data, accounts(data), ids.pots.voyage, TODAY);
    if (!d) throw new Error("found");
    expect(plain(d.view.fact?.text)).toBe(
      "Pour juin, il faudrait 230 € par mois",
    );
    expect(plain(d.view.targetDetail)).toBe("sur 3 000 € (objectif juin)");
    expect(d.pending.map((p) => p.id)).toEqual([
      ids.pendingTransfers.voyageBilletsDeTrain,
    ]);
    expect(d.fedBy.map((l) => [l.name, plain(l.amount), l.schedule])).toEqual([
      ["Voyage", "200 € par mois", "Tous les mois, versé le 5"],
    ]);
    expect(d.pays).toEqual([]);
    expect(rows(d.history)).toContainEqual({
      day: "Samedi 5 décembre",
      primary: "Virement depuis Compte courant",
      cents: 20000,
      sign: "ledger",
    });
  });

  it("Provision: _Sert à payer_ Assurance auto, 350 € en juillet", () => {
    const data = local();
    const d = potDetail(data, accounts(data), ids.pots.provision, TODAY);
    expect(d?.pays.map((l) => [l.name, plain(l.text)])).toEqual([
      ["Assurance auto", "350 € en juillet"],
    ]);
    // The row reads and speaks the bill's name with it (accounts.md § Pot detail).
    expect(d?.pays.map((l) => plain(l.label))).toEqual([
      "Assurance auto, 350 € en juillet",
    ]);
    expect(d?.fedBy.map((l) => plain(l.amount))).toEqual(["29,17 € par mois"]);
  });
});

describe("loanDetail", () => {
  it("Prêt auto: _Mensualité_, _Fin_, _Restants_ and today's payment", () => {
    const data = local();
    const d = loanDetail(data, accounts(data), ids.accounts.pretAuto, TODAY);
    if (!d) throw new Error("found");
    expect(plain(d.view.remaining)).toBe("3 240,00 €");
    expect(d.view.rows.map((r) => [r.label, plain(r.value)])).toEqual([
      ["Mensualité", "216 € le 10"],
      ["Fin", "Mars 2028"],
      ["Restants", "15 paiements"],
    ]);
    expect(d.lineId).toBe(ids.lines.pretAuto);
    expect(rows(d.payments)).toContainEqual({
      day: "Aujourd’hui",
      primary: "Prêt auto",
      cents: -21600,
      sign: "ledger",
    });
  });
});
