import type { Id, IsoDate, MonthKey, Transaction } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { type ActivityWorld, rowView, segmentsText } from "./rows";

const TODAY = "2026-12-10" as IsoDate;
const T = exampleIds.transactions;
const world: ActivityWorld = {
  today: TODAY,
  rules: exampleWorld.rules,
  lines: exampleWorld.lines,
  groups: exampleWorld.groups,
  accounts: exampleWorld.accounts,
  pots: exampleWorld.pots,
  defaultAccountId: exampleWorld.settings.defaultAccountId,
};
const tx = (id: string) =>
  exampleWorld.transactions.find((t) => t.id === id) as Transaction;
const view = (t: Transaction) => rowView(t, world);

describe("rowView (activity.md § Row anatomy)", () => {
  it("an expense: the line, its description, the amount unsigned in ink", () => {
    const row = view(tx(T.sortiesCine));
    expect(row.primary).toBe("Sorties");
    expect(segmentsText(row.secondary)).toBe("Ciné avec Léa");
    expect(row.amount).toEqual({
      cents: -3800,
      sign: "spending",
      neutral: false,
    });
    expect(row.avatar).toEqual({
      kind: "group",
      color: "abricot",
      icon: "local_bar",
    });
    expect(row.label).toBe(
      "Sorties, 38 euros, Ciné avec Léa, Compte courant, hier.",
    );
  });

  it("no description: the account", () => {
    const row = view(tx(T.carburant));
    expect(segmentsText(row.secondary)).toBe("Compte courant");
  });

  it("hors plan: the dashed avatar", () => {
    const row = view(tx(T.pharmacie));
    expect(row.primary).toBe("Hors plan");
    expect(row.avatar).toEqual({ kind: "unplanned" });
    expect(segmentsText(row.secondary)).toBe("Pharmacie");
  });

  it("automatic: the words, then bolt", () => {
    const row = view(tx(T.pretAuto));
    expect(row.primary).toBe("Prêt auto");
    expect(row.secondary).toEqual([
      { text: "Compte courant" },
      { text: "automatique", icon: "bolt" },
    ]);
    expect(row.label).toBe(
      "Prêt auto, 216 euros, Compte courant, aujourd’hui, enregistrée automatiquement.",
    );
  });

  it("the first tag after the description, sell before its name", () => {
    const row = view(tx(T.sortiesResto));
    expect(row.secondary).toEqual([
      { text: "Resto" },
      { text: "Anniversaire Léa", icon: "sell", iconBefore: true },
    ]);
    expect(row.label).toBe(
      "Sorties, 42 euros, Resto, Anniversaire Léa, Compte courant, mardi 8 décembre.",
    );
  });

  it("the account after the description when it isn't the line's default", () => {
    const courses = tx(T.coursesMardi);
    const row = view({
      ...courses,
      description: "Marché",
      accountId: exampleIds.accounts.compteCourant as Id,
    });
    expect(segmentsText(row.secondary)).toBe("Marché, Compte courant");
    expect(
      segmentsText(view({ ...courses, description: "Marché" }).secondary),
    ).toBe("Marché");
  });

  it("income with a plus sign", () => {
    const row = view(tx(T.salaire));
    expect(row.amount).toEqual({
      cents: 240000,
      sign: "spending",
      neutral: false,
    });
    expect(row.label).toBe(
      "Salaire, plus 2400 euros, Compte courant, samedi 5 décembre.",
    );
  });

  it("a refund: plus sign, secondary starts with Remboursement", () => {
    const row = view({ ...tx(T.pharmacie), type: "refund" });
    expect(row.amount.cents).toBe(740);
    expect(segmentsText(row.secondary)).toBe("Remboursement, Pharmacie");
  });

  it("a transfer: Virement vers the pot, the accounts, unsigned and neutral", () => {
    const row = view(tx(T.virementVoyage));
    expect(row.primary).toBe("Virement vers Voyage");
    expect(row.avatar).toEqual({ kind: "transfer" });
    expect(segmentsText(row.secondary)).toBe("Compte courant → Livret A");
    expect(row.amount).toEqual({ cents: 20000, sign: "none", neutral: true });
    expect(row.label).toBe(
      "Virement vers Voyage, 200 euros, Compte courant vers Livret A, samedi 5 décembre.",
    );
  });

  it("an adjustment: signed, the account", () => {
    const row = view({
      ...tx(T.pharmacie),
      type: "adjustment",
      amount: -1240,
      description: null,
    });
    expect(row.primary).toBe("Ajustement de solde");
    expect(row.avatar).toEqual({ kind: "adjustment" });
    expect(row.amount).toEqual({
      cents: -1240,
      sign: "ledger",
      neutral: false,
    });
    expect(segmentsText(row.secondary)).toBe("Compte courant");
  });

  it("paid with a pot, counts for another month", () => {
    const train = view(tx(T.billetsDeTrain));
    expect(train.secondary).toEqual([
      { text: "Billets de train" },
      { text: "Payée avec la poche Voyage", icon: "savings" },
    ]);
    expect(train.label).toBe(
      "Hors plan, 180 euros, Billets de train, Compte courant, mardi 1er décembre, payée avec la poche Voyage.",
    );
    const salaire = view({
      ...tx(T.salaire),
      date: "2026-12-04" as IsoDate,
      countsFor: "2026-12" as MonthKey,
    });
    expect(salaire.secondary).toEqual([
      { text: "Compte courant" },
      { text: "Compte pour décembre", icon: "event_repeat" },
    ]);
    // Its own month: nothing to say.
    expect(
      view({ ...tx(T.salaire), countsFor: "2026-12" as MonthKey }).secondary,
    ).toEqual([{ text: "Compte courant" }]);
  });

  it("before Pocket: no account, Avant Pocket then history", () => {
    const loyer = view({
      ...tx(T.loyer),
      beforePocket: true,
      source: "manual",
    });
    expect(loyer.secondary).toEqual([
      { text: "Avant Pocket", icon: "history" },
    ]);
    expect(loyer.label).toBe(
      "Loyer, 780 euros, samedi 5 décembre, avant Pocket.",
    );
    const spent = view({
      ...tx(T.pharmacie),
      beforePocket: true,
      description: null,
    });
    expect(spent.avatar).toEqual({ kind: "beforePocket" });
    expect(spent.primary).toBe("Hors plan");
  });
});
