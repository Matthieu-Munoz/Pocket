import {
  addedText,
  type Id,
  type IsoDate,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import * as detail from "./detail";
import { detailRows, detailSubtitle, pendingNote } from "./detail";
import type { ActivityWorld } from "./rows";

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

describe("detailSubtitle", () => {
  it("the type, then the day in words", () => {
    expect(detailSubtitle(tx(T.sortiesResto), TODAY)).toBe(
      "Dépense, mardi 8 décembre",
    );
    expect(detailSubtitle(tx(T.salaire), TODAY)).toBe(
      "Revenu, samedi 5 décembre",
    );
    expect(detailSubtitle(tx(T.virementVoyage), TODAY)).toBe(
      "Virement, samedi 5 décembre",
    );
    expect(detailSubtitle({ ...tx(T.pharmacie), type: "refund" }, TODAY)).toBe(
      "Remboursement, hier",
    );
    expect(
      detailSubtitle({ ...tx(T.pharmacie), type: "adjustment" }, TODAY),
    ).toBe("Ajustement de solde, hier");
  });
});

describe("a named expense's detail (activity.md § Transaction detail)", () => {
  const named = (over: Partial<Transaction>): Transaction => ({
    ...tx(T.pharmacie),
    description: null,
    name: "Pharmacie",
    emoji: "💊",
    ...over,
  });

  it("no line: Dépense hors plan (Remboursement hors plan), no Nom row", () => {
    expect(detailSubtitle(named({}), TODAY, world)).toBe(
      "Dépense hors plan, hier",
    );
    expect(
      detailSubtitle(
        named({ date: "2026-12-08" as IsoDate, type: "refund" }),
        TODAY,
        world,
      ),
    ).toBe("Remboursement hors plan, mardi 8 décembre");
    expect(detailRows(named({}), world).map((r) => r.label)).toEqual([
      "Compte",
    ]);
  });

  it("no name: the subtitle as today", () => {
    expect(detailSubtitle(tx(T.pharmacie), TODAY, world)).toBe("Dépense, hier");
    expect(detailSubtitle(named({ name: null }), TODAY, world)).toBe(
      "Dépense, hier",
    );
  });

  it("with a line: titled by its name, so a read-only Ligne row names the line, with its group's icon", () => {
    const withLine = named({
      lineId: exampleIds.lines.sorties as Id,
      description: "pharmacie de garde",
    });
    // Not outside the plan: it has a line.
    expect(detailSubtitle(withLine, TODAY, world)).toBe("Dépense, hier");
    expect(detailRows(withLine, world)).toEqual([
      { icon: "local_bar", label: "Ligne", value: "Sorties" },
      { icon: "account_balance", label: "Compte", value: "Compte courant" },
      { icon: "notes", label: "Description", value: "pharmacie de garde" },
    ]);
    // The name is the title now: no Nom row.
    // A line with its own icon: the Ligne row shows it (D14.6).
    const own = {
      ...world,
      lines: world.lines.map((l) =>
        l.id === exampleIds.lines.sorties ? { ...l, icon: "movie" } : l,
      ),
    };
    expect(detailRows(withLine, own)[0]).toEqual({
      icon: "movie",
      label: "Ligne",
      value: "Sorties",
    });
  });

  it("a line and no name: the line is the title, no Ligne row (as before)", () => {
    expect(
      detailRows(tx(T.sortiesCine), world).map((r) => r.label),
    ).not.toContain("Ligne");
    expect(
      detailRows(
        named({ lineId: exampleIds.lines.sorties as Id, name: null }),
        world,
      ).map((r) => r.label),
    ).toEqual(["Compte"]);
  });

  it("an income named Vinted with no line: Revenu hors plan", () => {
    expect(
      detailSubtitle(
        named({ type: "income", name: "Vinted", emoji: "👕" }),
        TODAY,
        world,
      ),
    ).toBe("Revenu hors plan, hier");
  });
});

describe("addedText, the shared one (RA-06)", () => {
  it("is not written again here", () => {
    expect("addedText" in detail).toBe(false);
  });

  it("when it was added, in Paris time", () => {
    expect(addedText(tx(T.sortiesResto))).toBe("Ajoutée le 8 déc. à 21 h 14");
  });

  it("automatic entries logged themselves", () => {
    expect(addedText(tx(T.loyer))).toBe("Notée toute seule le 5 déc.");
  });
});

describe("detailRows (activity.md § Transaction detail)", () => {
  it("account, description and tags", () => {
    expect(detailRows(tx(T.sortiesResto), world)).toEqual([
      { icon: "account_balance", label: "Compte", value: "Compte courant" },
      { icon: "notes", label: "Description", value: "Resto" },
      { icon: "sell", label: "Étiquettes", value: "Anniversaire Léa" },
    ]);
  });

  it("counts for, only when it isn't the date's month", () => {
    const salaire = {
      ...tx(T.salaire),
      date: "2026-12-04" as IsoDate,
      countsFor: "2026-12" as MonthKey,
    };
    expect(detailRows(salaire, world)).toContainEqual({
      icon: "event_repeat",
      label: "Compte pour",
      value: "Décembre",
    });
    expect(
      detailRows(
        { ...tx(T.salaire), countsFor: "2026-12" as MonthKey },
        world,
      ).map((r) => r.label),
    ).toEqual(["Compte"]);
  });

  it("paid with a pot", () => {
    expect(detailRows(tx(T.billetsDeTrain), world)).toContainEqual({
      icon: "savings",
      label: null,
      value: "Payée avec la poche Voyage",
    });
  });

  it("a transfer: De, Vers, and the savings line it settles", () => {
    expect(detailRows(tx(T.virementVoyage), world)).toEqual([
      { icon: "account_balance", label: "De", value: "Compte courant" },
      { icon: "savings", label: "Vers", value: "Livret A, Voyage" },
      { icon: "savings", label: null, value: "Épargne : Voyage, décembre" },
    ]);
  });

  it("before Pocket: Avant Pocket in place of the account", () => {
    expect(
      detailRows({ ...tx(T.loyer), beforePocket: true }, world)[0],
    ).toEqual({ icon: "history", label: "Compte", value: "Avant Pocket" });
  });

  it("a pot's adjustment names the pot", () => {
    expect(
      detailRows(
        {
          ...tx(T.pharmacie),
          type: "adjustment",
          accountId: exampleIds.accounts.livretA as Id,
          potId: exampleIds.pots.voyage as Id,
          description: null,
        },
        world,
      )[0],
    ).toEqual({
      icon: "account_balance",
      label: "Compte",
      value: "Livret A, Voyage",
    });
  });
});

describe("pendingNote (activity.md § Transaction detail: pot-paid)", () => {
  const pending = exampleWorld.pendingTransfers;

  it("the linked pending transfer while it waits", () => {
    expect(pendingNote(tx(T.billetsDeTrain), pending, world)).toEqual({
      id: exampleIds.pendingTransfers.voyageBilletsDeTrain,
      text: "180\u00a0€ à reprendre de la poche Voyage",
      href: `/accounts?pending=${exampleIds.pendingTransfers.voyageBilletsDeTrain}#virements`,
      action: "Voir le virement à faire",
    });
  });

  it("none once done or deleted, nor on a plain expense", () => {
    const done = pending.map((p) => ({
      ...p,
      doneAt: "2026-12-10T10:00:00.000Z",
    }));
    expect(pendingNote(tx(T.billetsDeTrain), done, world)).toBe(null);
    const deleted = pending.map((p) => ({
      ...p,
      deletedAt: "2026-12-10T10:00:00.000Z",
    }));
    expect(pendingNote(tx(T.billetsDeTrain), deleted, world)).toBe(null);
    expect(pendingNote(tx(T.sortiesResto), pending, world)).toBe(null);
  });
});
