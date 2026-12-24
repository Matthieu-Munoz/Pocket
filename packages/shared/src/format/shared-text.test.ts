import { describe, expect, it } from "vitest";
import { sharedPurchase } from "./shared-text";

const amount = (text: string) => sharedPurchase(text).amount;

describe("a text shared to Pocket (SY-76)", () => {
  it("takes the one amount it names, and keeps its words", () => {
    expect(
      sharedPurchase("Paiement CB de 12,90 EUR\nchez Boulangerie le 23/12"),
    ).toEqual({
      amount: 1290,
      note: "Paiement CB de 12,90 EUR chez Boulangerie le 23/12",
    });
    expect(amount("Total : 8 €")).toBe(800);
    expect(amount("Total € 45.50, merci")).toBe(4550);
    expect(amount("Débit de -12,90€")).toBe(1290);
    expect(amount("Tu as payé 20 euros.")).toBe(2000);
    expect(amount("Virement de 1 234,56 € reçu")).toBe(123456);
    expect(amount("Virement de 1\u202f234,56\u00a0€ reçu")).toBe(123456);
    expect(amount("Facture de 1.234,56 EUR")).toBe(123456);
  });

  it("the same amount twice is one amount", () => {
    expect(amount("Achat 12,90 €. Total 12,90 EUR")).toBe(1290);
  });

  it("several amounts, or none: it doesn't choose", () => {
    expect(amount("CB 12,90 EUR. Solde : 512,30 EUR")).toBeNull();
    expect(amount("Rendez-vous le 23 à 14 h, réf. 12345")).toBeNull();
    expect(amount("Offert : 0,00 €")).toBeNull();
  });

  it("a number with no currency beside it, a date or a longer number is no amount", () => {
    expect(amount("Carte 1234 le 23.12.2026")).toBeNull();
    expect(amount("Carte 1234 120,00 EUR")).toBe(12000);
    expect(amount("Achat le 15 120,00 EUR")).toBeNull();
    expect(amount("Prix 12,345 €")).toBeNull();
    expect(amount("Zone EUROPE 12")).toBeNull();
  });

  // `12 120,00`: a thousand's space, or the end of a date and an amount?
  it("a number just before the amount is never its thousands", () => {
    // A whole date or time is no part of it: what follows is the amount.
    expect(amount("PAIEMENT CB 23/12 120,00 EUR CARREFOUR")).toBe(12000);
    expect(amount("Achat du 23/12/26 120,00 €")).toBe(12000);
    expect(amount("Achat du 23/12/2026 120,00 €")).toBe(12000);
    expect(amount("CB à 14h30 120,00 €")).toBe(12000);
    expect(amount("CB à 14:30 120,00 €")).toBe(12000);
    // Anything else it can't tell: none.
    for (const text of [
      "Facture n°45 120,00 €",
      "Facture n° 45 120,00 €",
      "Carte X123 450,00 EUR",
      "CB*123 450,00 EUR",
      "Achat du 23-12 120,00 €",
      "Réf:45 120,00 €",
      "Commande 45 120,00 €",
      "Achat 23 12 120,00 €",
      "Achat le 23/12 26 120,00 €",
    ])
      expect(amount(text), text).toBeNull();
  });

  it("thousands with a space, after a word for a sum or a currency", () => {
    for (const text of [
      "Virement de 1 234,56 € reçu",
      "Montant : 1 234,56 €",
      "Montant:1 234,56 EUR",
      "Total 1 234,56 €",
      "Tu as payé 1 234,56 € hier",
      "Débit de -1 234,56 €",
      "EUR 1 234,56 chez Meubles",
      "1 234,56 € chez Meubles",
      "Le 23/12, un achat de 1 234,56 €",
    ])
      expect(amount(text), text).toBe(123456);
  });

  it("only an amount: it is the amount, with nothing to write beside it", () => {
    expect(sharedPurchase(" 12,90 € ")).toEqual({ amount: 1290, note: "" });
    expect(sharedPurchase("  \n ")).toEqual({ amount: null, note: "" });
  });
});
