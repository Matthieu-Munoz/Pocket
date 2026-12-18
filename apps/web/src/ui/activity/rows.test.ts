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
  it("an expense: the purchase, its line, the amount unsigned in ink", () => {
    const row = view(tx(T.sortiesCine));
    expect(row.primary).toBe("Ciné avec Léa");
    expect(segmentsText(row.secondary)).toBe("Sorties");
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
      "Ciné avec Léa, 38 euros, Sorties, Compte courant, hier.",
    );
  });

  it("no description: omit the default account", () => {
    const row = view(tx(T.carburant));
    expect(segmentsText(row.secondary)).toBe("");
  });

  it("a line with its own icon: the tile shows it, on the group's colour (D14.6)", () => {
    const own: ActivityWorld = {
      ...world,
      lines: world.lines.map((l) =>
        l.id === exampleIds.lines.sorties ? { ...l, icon: "movie" } : l,
      ),
    };
    expect(rowView(tx(T.sortiesCine), own).avatar).toEqual({
      kind: "group",
      color: "abricot",
      icon: "movie",
    });
  });

  it("hors plan: the dashed avatar", () => {
    const row = view(tx(T.pharmacie));
    expect(row.primary).toBe("Pharmacie");
    expect(row.avatar).toEqual({ kind: "unplanned" });
    expect(segmentsText(row.secondary)).toBe("Hors plan");
  });

  describe("a named expense (owner round, item 4)", () => {
    const named = (over: Partial<Transaction>) =>
      view({
        ...tx(T.pharmacie),
        description: null,
        name: "Pharmacie",
        emoji: "💊",
        ...over,
      });

    it("no line: its name, Hors plan under it, its emoji in the dashed circle", () => {
      const row = named({});
      expect(row.primary).toBe("Pharmacie");
      expect(row.secondary).toEqual([{ text: "Hors plan" }]);
      expect(row.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
      // Its name, the amount, then hors plan; the emoji isn't spoken.
      expect(row.label).toBe(
        "Pharmacie, 7 euros 40, hors plan, Compte courant, hier.",
      );
    });

    it("with a description: Hors plan, then the description", () => {
      const row = named({ description: "pharmacie de garde" });
      expect(segmentsText(row.secondary)).toBe("Hors plan, pharmacie de garde");
      expect(row.label).toBe(
        "Pharmacie, 7 euros 40, hors plan, pharmacie de garde, Compte courant, hier.",
      );
    });

    it("the account only when it isn't the default", () => {
      const row = named({ accountId: exampleIds.accounts.especes as Id });
      expect(segmentsText(row.secondary)).toBe("Hors plan, Espèces");
    });

    it("a name only: more_horiz; an emoji only: Hors plan as today", () => {
      expect(named({ emoji: null }).avatar).toEqual({ kind: "unplanned" });
      const emojiOnly = named({ name: null });
      expect(emojiOnly.primary).toBe("Dépense hors plan");
      expect(emojiOnly.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
      expect(segmentsText(emojiOnly.secondary)).toBe("");
    });

    it("a refund: Remboursement leads, then Hors plan", () => {
      const row = named({ type: "refund" });
      expect(row.primary).toBe("Pharmacie");
      expect(segmentsText(row.secondary)).toBe("Remboursement, Hors plan");
    });

    it("neither name nor emoji: exactly today's view", () => {
      const before = view(tx(T.pharmacie));
      expect(view({ ...tx(T.pharmacie), name: null, emoji: null })).toEqual(
        before,
      );
      expect(before.avatar).toEqual({ kind: "unplanned" });
    });

    it("given a line later: titled by its name, the line leading the second line, its group icon on the tile", () => {
      const L = exampleIds.lines;
      const row = named({
        lineId: L.sorties as Id,
        accountId: exampleIds.accounts.compteCourant as Id,
      });
      expect(row.primary).toBe("Pharmacie");
      // The detail's round avatar shows the name's emoji on the group's
      // fill, as on Android (D14.7); the list's tile keeps the icon.
      expect(row.avatar).toEqual({
        kind: "group",
        color: "abricot",
        icon: "local_bar",
        emoji: "💊",
      });
      expect(segmentsText(row.secondary)).toBe("Sorties");
      // Its name, the amount, then its line; the emoji isn't spoken.
      expect(row.label).toBe(
        "Pharmacie, 7 euros 40, Sorties, Compte courant, hier.",
      );
      // A description follows the line.
      const described = named({
        lineId: L.sorties as Id,
        description: "pharmacie de garde",
      });
      expect(segmentsText(described.secondary)).toBe(
        "Sorties, pharmacie de garde",
      );
      expect(described.label).toBe(
        "Pharmacie, 7 euros 40, Sorties, pharmacie de garde, Compte courant, hier.",
      );
      // A name with no emoji: the group's icon, as any row of the line.
      expect(named({ lineId: L.sorties as Id, emoji: null }).avatar).toEqual({
        kind: "group",
        color: "abricot",
        icon: "local_bar",
      });
    });

    it("Carrefour 🛒 on Courses: Carrefour, then Courses, the cart on the group", () => {
      const carrefour = (accountId: string) =>
        named({
          lineId: exampleIds.lines.courses as Id,
          accountId: accountId as Id,
          name: "Carrefour",
          emoji: "🛒",
          amount: 420,
        });
      // From the card, Courses' own account: no account on the row.
      const row = carrefour(exampleIds.accounts.carteTitresRestaurant);
      expect(row.primary).toBe("Carrefour");
      expect(row.secondary).toEqual([{ text: "Courses" }]);
      expect(row.avatar).toMatchObject({ kind: "group" });
      expect(row.label).toBe(
        "Carrefour, 4 euros 20, Courses, Carte titres-restaurant, hier.",
      );
      // From another account: it shows after the line.
      expect(
        segmentsText(carrefour(exampleIds.accounts.compteCourant).secondary),
      ).toBe("Courses, Compte courant");
    });

    it("an old row on a line (a description, no name) leads with the description", () => {
      const row = view(tx(T.sortiesCine));
      expect(row.primary).toBe("Ciné avec Léa");
      expect(segmentsText(row.secondary)).toBe("Sorties");
      expect(row.avatar).toEqual({
        kind: "group",
        color: "abricot",
        icon: "local_bar",
      });
    });

    it("an income named Vinted 👕 with no line: Vinted, Hors plan, the shirt", () => {
      const row = named({
        type: "income",
        name: "Vinted",
        emoji: "👕",
        amount: 1500,
      });
      expect(row.primary).toBe("Vinted");
      expect(row.avatar).toEqual({ kind: "unplanned", emoji: "👕" });
      expect(segmentsText(row.secondary)).toBe("Hors plan");
    });

    it("its line deleted: hors plan again under its own name", () => {
      const row = named({
        lineId: "00000000-0000-4000-8000-0000000000ff" as Id,
      });
      expect(row.primary).toBe("Pharmacie");
      expect(row.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
      expect(segmentsText(row.secondary)).toBe("Hors plan");
    });
  });

  it("automatic: the words, then bolt", () => {
    const row = view(tx(T.pretAuto));
    expect(row.primary).toBe("Prêt auto");
    expect(row.secondary).toEqual([{ text: "automatique", icon: "bolt" }]);
    expect(row.label).toBe(
      "Prêt auto, 216 euros, Compte courant, aujourd’hui, enregistrée automatiquement.",
    );
  });

  it("the first tag after the description, sell before its name", () => {
    const row = view(tx(T.sortiesResto));
    expect(row.secondary).toEqual([
      { text: "Sorties" },
      { text: "Anniversaire Léa", icon: "sell", iconBefore: true },
    ]);
    expect(row.label).toBe(
      "Resto, 42 euros, Sorties, Anniversaire Léa, Compte courant, mardi 8 décembre.",
    );
  });

  it("the account after the description when it isn't the line's default", () => {
    const courses = tx(T.coursesMardi);
    const row = view({
      ...courses,
      description: "Marché",
      accountId: exampleIds.accounts.compteCourant as Id,
    });
    expect(segmentsText(row.secondary)).toBe("Courses, Compte courant");
    expect(
      segmentsText(view({ ...courses, description: "Marché" }).secondary),
    ).toBe("Courses");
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
    expect(segmentsText(row.secondary)).toBe("Remboursement, Hors plan");
  });

  it("a transfer: Virement vers the pot, the accounts, unsigned and neutral", () => {
    const row = view(tx(T.virementVoyage));
    expect(row.primary).toBe("Vers Voyage");
    expect(row.avatar).toEqual({ kind: "transfer" });
    expect(segmentsText(row.secondary)).toBe("");
    expect(row.amount).toEqual({ cents: 20000, sign: "none", neutral: true });
    expect(row.label).toBe(
      "Vers Voyage, 200 euros, Compte courant vers Livret A, samedi 5 décembre.",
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
      { text: "Hors plan" },
      { text: "Payée avec la poche Voyage", icon: "savings" },
    ]);
    expect(train.label).toBe(
      "Billets de train, 180 euros, hors plan, Compte courant, mardi 1er décembre, payée avec la poche Voyage.",
    );
    const salaire = view({
      ...tx(T.salaire),
      date: "2026-12-04" as IsoDate,
      countsFor: "2026-12" as MonthKey,
    });
    expect(salaire.secondary).toEqual([
      { text: "Compte pour décembre", icon: "event_repeat" },
    ]);
    // Its own month: nothing to say.
    expect(
      view({ ...tx(T.salaire), countsFor: "2026-12" as MonthKey }).secondary,
    ).toEqual([]);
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
    expect(spent.primary).toBe("Dépense hors plan");
  });
});

describe("Activity purchases", () => {
  it("keeps the actual name and falls back to the old description before the line", () => {
    const old = tx(T.sortiesCine);
    const row = view(old);
    expect(row.primary).toBe("Ciné avec Léa");
    expect(row.secondary[0]?.text).toBe("Sorties");
    expect(view({ ...old, name: "Cinéma" }).primary).toBe("Cinéma");
  });
  it("keeps the amount of an expense paid with a pot in lighter ink", () => {
    expect(view(tx(T.billetsDeTrain)).amount.neutral).toBe(true);
  });
});

it("keeps a second matching tag visible and available to a screen reader", () => {
  const row = view({ ...tx(T.sortiesResto), tags: ["Léa", "Vacances"] });
  expect(segmentsText(row.secondary)).toContain("Léa, Vacances");
  expect(row.label).toContain("Léa, Vacances");
});
