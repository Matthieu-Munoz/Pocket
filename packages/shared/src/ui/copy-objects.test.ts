// The copy objects both apps import (RC14): the locks' wording, one place.
import { describe, expect, it } from "vitest";
import { NARROW_NBSP, NBSP } from "../format/money";
import { ACCOUNTS_COPY, accountFormTitle, potFormTitle } from "./accounts";
import { ACTIVITY_COPY, addedText, duplicateMeta } from "./activity";
import { FAILURE_COPY } from "./failure";
import { OUTLOOK_COPY } from "./outlook-copy";
import { SUBSCRIPTIONS_COPY } from "./subscriptions";

describe("OUTLOOK_COPY (À venir lock)", () => {
  it("has the lock's words", () => {
    expect(OUTLOOK_COPY.empty).toBe("Rien de prévu pour l’instant");
    expect(OUTLOOK_COPY.projectTitle).toBe("Prévoir un projet");
    expect(OUTLOOK_COPY.tightest("mars")).toBe(`le plus serré${NBSP}: mars`);
    expect(OUTLOOK_COPY.potPays("Taxe foncière", "520 €")).toBe(
      "Taxe foncière, 520 €, est payée par sa poche.",
    );
    expect(OUTLOOK_COPY.openPlanOf("d’avril")).toBe("Ouvrir le plan d’avril");
  });
});

describe("SUBSCRIPTIONS_COPY (Abonnements lock, WP-06)", () => {
  it("has the lock's empty sentence and reminders", () => {
    expect(SUBSCRIPTIONS_COPY.empty).toBe(
      "Ce qui revient tout seul, avec sa prochaine date et son prix sur un an",
    );
    expect(SUBSCRIPTIONS_COPY.cancelReminder(1)).toBe(
      "Pense à le résilier de ton côté.",
    );
    expect(SUBSCRIPTIONS_COPY.cancelReminder(3)).toBe(
      "Pense à les résilier de ton côté.",
    );
    expect(SUBSCRIPTIONS_COPY.inPlan("13,49 €", 15)).toBe(
      "Déjà dans ton plan, 13,49 € le 15",
    );
    expect(SUBSCRIPTIONS_COPY.inPlan("30 €", null)).toBe(
      "Déjà dans ton plan, 30 €",
    );
    expect(SUBSCRIPTIONS_COPY.inPlan("30 €", 1)).toBe(
      "Déjà dans ton plan, 30 € le 1er",
    );
    expect(SUBSCRIPTIONS_COPY.stopAll(1, "Netflix")).toBe("Arrêter Netflix");
    expect(SUBSCRIPTIONS_COPY.stopAll(2, "Netflix")).toBe("Arrêter ces 2");
    expect(SUBSCRIPTIONS_COPY.dayOption(1)).toBe("Le 1er");
    expect(SUBSCRIPTIONS_COPY.dayOption(31)).toBe("Le 31");
  });
});

describe("ACTIVITY_COPY: Noté deux fois ? and when it was added (RA-06, WT10)", () => {
  const tx = (source: "manual" | "automatic", createdAt: string) => ({
    source,
    createdAt,
  });

  it("has the lock's sheet: two buttons, the second deleted", () => {
    expect(ACTIVITY_COPY.duplicate).toEqual({
      title: `Noté deux fois${NARROW_NBSP}?`,
      see: "Voir",
      removeSecond: "Supprimer le deuxième",
      keepBoth: "Garder les deux",
    });
    expect(duplicateMeta("2026-12-08T08:40:00.000Z", "le téléphone")).toBe(
      "à 9 h 40, sur le téléphone",
    );
  });

  it("says when an expense was added, in Paris time, and an automatic one as the lock does", () => {
    expect(addedText(tx("manual", "2026-12-08T20:14:00.000Z"))).toBe(
      "Ajoutée le 8 déc. à 21 h 14",
    );
    expect(addedText(tx("automatic", "2026-12-05T06:00:00.000Z"))).toBe(
      "Notée toute seule le 5 déc.",
    );
  });

  it("has the empty breakdown's sentence", () => {
    expect(ACTIVITY_COPY.breakdownEmpty).toBe(
      "Les lignes apparaîtront avec ta première dépense.",
    );
  });
});

describe("FAILURE_COPY (RC21)", () => {
  it("says the page failed without blaming the server", () => {
    expect(FAILURE_COPY.sentence).not.toMatch(/serveur/);
    expect(FAILURE_COPY.retry).toBe("Réessayer");
    expect(FAILURE_COPY.server).toBe(
      "Pocket ne répond pas. Réessaie dans un moment.",
    );
  });
});

describe("account and pot form titles (AM15)", () => {
  it("say new or modify, and what", () => {
    expect(accountFormTitle("current", false)).toBe("Nouveau compte courant");
    expect(accountFormTitle("mealVoucher", false)).toBe(
      "Nouvelle carte titres-restaurant",
    );
    expect(accountFormTitle("loan", false)).toBe("Nouveau prêt");
    expect(accountFormTitle("current", true)).toBe("Modifier le compte");
    expect(accountFormTitle("loan", true)).toBe("Modifier le prêt");
    expect(potFormTitle(false)).toBe("Nouvelle poche");
    expect(potFormTitle(true)).toBe("Modifier la poche");
    expect(ACCOUNTS_COPY.createPot).toBe("Créer une poche");
  });
});
