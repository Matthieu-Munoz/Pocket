import { describe, expect, it } from "vitest";
import type { MonthKey } from "../../domain/primitives";
import {
  type ExampleWorld,
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { stateFromWorld } from "../../fixtures/state-from-world";
import { NBSP } from "../../format/money";
import { accountsBundle } from "../../views/accounts";
import { monthInputFor } from "../../views/month-input";
import { debtViews } from "./debt";

function views(changes: Partial<ExampleWorld> = {}) {
  const state = stateFromWorld({ ...W, baselineExcludes: [], ...changes });
  const bundle = accountsBundle(state, { today: W.today });
  return debtViews(bundle, monthInputFor(state, bundle.current));
}

describe("debtViews", () => {
  it("draws a loan with its loan line's icon, else its group's (FV-09)", () => {
    const lines = W.lines.map((l) =>
      l.id === X.lines.pretAuto ? { ...l, icon: null } : l,
    );
    const [car, student] = views({ lines });
    expect(car?.bar.icon).toBe("account_balance");
    expect(student?.bar.icon).toBe("school");
  });

  it("states the balance and end on the bar, with full spoken dates, and targets loan or line actions", () => {
    const [car, student] = views();
    expect(car).toMatchObject({
      id: X.accounts.pretAuto,
      remaining: 324000,
      bar: {
        level: 1 - 324000 / (48 * 21600),
        color: "ardoise",
        icon: "directions_car",
        outline: false,
        over: false,
        planned: false,
        end: "mars 2028",
      },
      endLabel: "mars 2028",
      remainingLabel: "Il reste 3 240 € à rembourser",
      spoken: "Prêt auto, reste 3240 euros à payer, fini en mars 2028",
      discrepancyLabel: null,
      actions: [
        {
          kind: "correct",
          label: "Corriger le reste",
          id: X.accounts.pretAuto,
        },
        { kind: "payments", label: "Paiements", id: X.lines.pretAuto },
      ],
      menu: [
        {
          kind: "editPayment",
          label: "Modifier la mensualité",
          id: X.lines.pretAuto,
        },
        { kind: "edit", label: "Modifier", id: X.accounts.pretAuto },
        { kind: "delete", label: "Supprimer", id: X.accounts.pretAuto },
      ],
    });
    expect(student).toMatchObject({
      bar: { icon: "school" },
      endLabel: "déc. 2027",
      spoken: "Prêt étudiant, reste 1235 euros à payer, fini en décembre 2027",
    });
  });

  it("reserves the estimate and interest note for the selected trial", () => {
    const [car] = views();
    expect(car).toMatchObject({
      trialPrompt: "Et si tu payais chaque mois",
      paymentLabel: "216 €",
      paymentSpoken: "216 euros par mois",
      result: "Fini en mars 2028",
      trials: [
        {
          paymentLabel: "266 €",
          paymentSpoken: "266 euros par mois",
          result: "Fini vers janv. 2028, 2 mois plus tôt",
          spoken:
            "Fini vers janvier 2028, 2 mois plus tôt. Calcul sans les intérêts",
          note: "Calcul sans les intérêts",
        },
        {
          paymentLabel: "316 €",
          result: "Fini vers nov. 2027, 4 mois plus tôt",
        },
      ],
    });
  });

  it.each([
    { frequency: "every2" as const },
    { archivedAt: "2026-12-10T12:00:00.000Z" },
    { endMonth: "2026-11" as MonthKey },
  ])(
    "keeps payment history without describing or editing a monthly payment for %o",
    (changes) => {
      const lines = W.lines.map((l) =>
        l.id === X.lines.pretAuto ? { ...l, ...changes } : l,
      );
      const [car] = views({ lines });
      expect(car).toMatchObject({
        paymentLabel: null,
        paymentSpoken: null,
        trialPrompt: null,
        trials: [],
        actions: [
          { kind: "correct" },
          { kind: "payments", id: X.lines.pretAuto },
        ],
        menu: [{ kind: "edit" }, { kind: "delete" }],
      });
    },
  );

  it("reports the plan's own end only for a material difference", () => {
    const lines = W.lines.map((l) =>
      l.id === X.lines.pretAuto ? { ...l, endMonth: "2028-05" as MonthKey } : l,
    );
    expect(views({ lines })[0]?.discrepancyLabel).toBe(
      "Dans ton plan, il s’arrête en mai 2028.",
    );
  });

  it("keeps the split purchase's payments and Plan link, without a try or a loan menu", () => {
    expect(views().at(-1)).toMatchObject({
      endLabel: "févr. 2027",
      remainingLabel: "Il reste 600 € à payer",
      countLabel: "2 paiements sur 4",
      trialPrompt: null,
      trials: [],
      actions: [
        { kind: "line", id: X.lines.ordinateur, label: "Voir la ligne" },
        { kind: "payments", id: X.lines.ordinateur, label: "Paiements" },
      ],
      menu: [],
    });
  });

  it("does not invent a date or line action and gives a paid loan a full bar", () => {
    const lines = W.lines.filter((l) => l.id !== X.lines.pretAuto);
    const [car] = views({ lines });
    expect(car).toMatchObject({
      endLabel: null,
      bar: { level: null, outline: true, end: null },
      result: null,
      trialPrompt: null,
      actions: [{ kind: "correct" }],
      menu: [{ kind: "edit" }, { kind: "delete" }],
    });
    const accounts = W.accounts.map((a) =>
      a.id === X.accounts.pretAuto ? { ...a, startingBalance: 21600 } : a,
    );
    expect(views({ accounts })[0]).toMatchObject({
      level: 1,
      bar: { level: 1, outline: false, end: "remboursé" },
      endLabel: "remboursé",
      trialPrompt: null,
      spoken: "Prêt auto, remboursé",
    });
  });
});

it("keeps the payment just tried on the loan's line, and puts it back (AC-29)", () => {
  const car = views().find((r) => r.id === X.accounts.pretAuto);
  expect(car?.trials[0]?.keep).toEqual({
    label: `Garder 266${NBSP}€`,
    spoken: "Garder 266 euros",
    saved: `266${NBSP}€ par mois`,
    save: {
      type: "line.patch",
      id: X.lines.pretAuto,
      body: { amount: 26600 },
    },
    undo: {
      type: "line.patch",
      id: X.lines.pretAuto,
      body: { amount: 21600 },
    },
  });
});

it("links a split purchase to its payments, as a loan (AC-34)", () => {
  const split = views().find((r) => r.id === X.lines.ordinateur);
  expect(split?.actions.map((a) => [a.label, a.id])).toEqual([
    ["Voir la ligne", X.lines.ordinateur],
    ["Paiements", X.lines.ordinateur],
  ]);
});
