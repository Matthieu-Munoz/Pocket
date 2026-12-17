import { describe, expect, it } from "vitest";
import { DEC, d } from "../../engine/first-month.testkit";
import { exampleWorld, exampleIds as ids } from "../../fixtures/example-world";
import { buildMonthInput } from "../../fixtures/month-input";
import { potView } from "./pot";

const today = d("2026-12-10");
const input = buildMonthInput(exampleWorld, DEC);
const voyage = input.pots.find((p) => p.id === ids.pots.voyage);
const savings = input.pots.find((p) => p.id === ids.pots.epargneGenerale);
const provision = input.pots.find((p) => p.id === ids.pots.provision);
const line = input.lines.find((l) => l.id === ids.lines.voyage);
if (!voyage || !savings || !provision || !line) throw new Error("pot fixtures");

describe("Comptes pot", () => {
  it("names the whole pot, showing the amount held, promised money and distinct projected level", () => {
    const view = potView(voyage, input, today);
    expect(view).toMatchObject({
      id: voyage.id,
      accountId: voyage.accountId,
      name: "Voyage",
      icon: "flight",
      balance: "1 800 €",
      goal: "sur 3 000 €",
      fact: "sur 3 000 €",
      owed: "dont 180 € à reprendre",
      level: 0.6,
      laterLevel: 0.94,
      reached: false,
      spoken: "Poche Voyage, 1800 euros sur 3000 euros",
      bill: null,
      create: null,
      lines: [],
      pay: {
        potId: voyage.id,
        label: "Payer avec cette poche",
        disabled: false,
      },
      editor: {
        lineId: line.id,
        label: "Chaque mois",
        amount: 20000,
        amountText: "200 €",
        decrease: { amount: 19000, spoken: "10 euros de moins" },
        increase: { amount: 21000, spoken: "10 euros de plus" },
        aim: {
          amount: 23000,
          label: "Viser 3 000 €",
          spoken: "Viser 3000 euros",
        },
        change: null,
      },
      result: {
        amount: "2 820 €",
        suffix: " en juin",
        text: "2 820 € en juin",
        spoken: "2820 euros en juin",
      },
    });
  });
  it("offers a reversible patch only with a real change, preserving today's fill", () => {
    const draft = potView(voyage, input, today, 23000);
    expect(draft).toMatchObject({
      level: 0.6,
      laterLevel: 1,
      reached: false,
      pay: null,
      editor: {
        amount: 23000,
        aim: null,
        change: {
          effect: "30 € de moins à dépenser par mois, dès janvier",
          keep: "Garder 230 €",
          cancel: "Annuler",
          saved: "230 € par mois dès janvier",
          save: { type: "line.patch", id: line.id, body: { amount: 23000 } },
          undo: { type: "line.patch", id: line.id, body: { amount: 20000 } },
        },
      },
      result: {
        text: "3 000 € en juin, objectif atteint",
        spoken: "3000 euros en juin, objectif atteint",
      },
    });
    expect(potView(voyage, input, today, 20000).editor?.change).toBeNull();
    const beforePayment = { ...input, transactions: [] };
    expect(
      potView(voyage, beforePayment, today, 18000).editor?.change?.effect,
    ).toBe("20 € de plus à dépenser par mois, dès décembre");
  });

  it("shows a real bill under its other name, uses exact cents and speaks the actual step", () => {
    expect(potView(provision, input, today)).toMatchObject({
      bill: "pour Assurance auto, 350 € en juillet",
      editor: {
        amountText: "29,17 €",
        increase: { amount: 3000, spoken: "83 centimes de plus" },
        aim: null,
      },
      result: { text: "350,04 € en juillet, objectif atteint" },
    });
    expect(
      potView({ ...provision, name: "Assurance auto" }, input, today).bill,
    ).toBeNull();
  });

  it("uses the lid only when the goal is already reached, with no lower or equal projected fill", () => {
    expect(
      potView({ ...voyage, balance: 330000, owedBack: 0 }, input, today),
    ).toMatchObject({
      reached: true,
      level: 1,
      laterLevel: null,
      fact: "objectif atteint",
      result: {
        amount: null,
        text: "Objectif atteint",
        spoken: "Objectif atteint",
      },
      editor: { aim: null },
    });
    expect(potView(voyage, input, today, 1000)).toMatchObject({
      laterLevel: null,
      editor: { decrease: null },
    });
  });

  it("never offers a second target when the current balance has already filled the pot", () => {
    const pot = { ...voyage, balance: 300000, owedBack: 200000 };
    expect(potView(pot, input, today)).toMatchObject({
      reached: true,
      editor: { aim: null },
      result: { text: "Objectif atteint" },
    });
  });
  it("allows paying only out of available funds, including when a repayment empties the pot", () => {
    const view = potView(
      { ...savings, balance: 2000, owedBack: 2000 },
      input,
      today,
    );
    expect(view.pay).toMatchObject({
      disabled: true,
      hint: "La poche est vide",
    });
    expect(potView({ ...savings, balance: 0 }, input, today).level).toBe(0);
    expect(potView(savings, input, today)).toMatchObject({
      level: 1,
      goal: null,
      laterLevel: null,
      fact: "+100 € par mois",
      spoken: "Poche Épargne générale, 4080 euros, plus 100 euros par mois",
      result: { text: "4 680 € en juin" },
    });
  });

  it("prefills a savings line only for a pot without one and lists other rhythms separately", () => {
    const none = potView(savings, { ...input, lines: [] }, today);
    expect(none).toMatchObject({
      fact: "sans objectif",
      editor: null,
      lines: [],
      result: null,
      create: { label: "Mettre de côté", kind: "savings", potId: savings.id },
    });
    const extra = {
      ...line,
      id: ids.lines.epargneGenerale,
      name: "Prime",
      amount: 18000,
    };
    const many = potView(voyage, { ...input, lines: [line, extra] }, today);
    expect(many).toMatchObject({
      editor: null,
      create: null,
      lines: [
        { lineId: line.id, name: "Voyage", amount: "200 €" },
        { lineId: extra.id, name: "Prime", amount: "180 €" },
      ],
    });
    const yearly = potView(
      voyage,
      { ...input, lines: [{ ...extra, frequency: "yearly" }] },
      today,
    );
    expect(yearly).toMatchObject({
      editor: null,
      lines: [{ lineId: extra.id, name: "Prime", amount: "180 €" }],
    });
  });

  it.each([
    [192000, "Il manquait 300 € en décembre"],
    [150000, "Objectif de décembre dépassé de 120 €"],
    [162000, "Objectif atteint"],
  ])(
    "reports the fact at a past deadline of %i cents even after reaching today's goal",
    (targetAmount, text) => {
      const view = potView(
        { ...voyage, targetMonth: DEC, targetAmount, balance: 400000 },
        input,
        d("2027-01-15"),
      );
      expect(view).toMatchObject({
        laterLevel: null,
        result: { amount: null, text },
        editor: { aim: null },
      });
    },
  );
});
