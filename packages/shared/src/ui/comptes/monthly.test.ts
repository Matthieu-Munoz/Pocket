import { expect, it } from "vitest";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { stateFromWorld } from "../../fixtures/state-from-world";
import { NBSP } from "../../format/money";
import { comptesPage } from "../../views/comptes";
import { monthlySheet } from "./monthly";

const { input } = comptesPage(stateFromWorld(W), W.today);
const { voyage } = X.pots;

it("takes an exact amount with the page's own sentence and button", () => {
  expect(monthlySheet(input, W.today, voyage)).toMatchObject({
    title: "Chaque mois",
    amount: 20000,
    hint: null,
    button: `Garder 200${NBSP}€`,
    valid: false,
  });
  expect(monthlySheet(input, W.today, voyage, 21500)).toMatchObject({
    lineId: X.lines.voyage,
    hint: `15${NBSP}€ de moins à dépenser par mois, dès janvier`,
    button: `Garder 215${NBSP}€`,
    valid: true,
  });
});

it("saves neither a cleared field nor an amount the pot can't take", () => {
  for (const amount of [null, 0, 500])
    expect(monthlySheet(input, W.today, voyage, amount)).toMatchObject({
      amount,
      // A cleared field says nothing yet.
      hint: amount === null ? null : `Indique au moins 10${NBSP}€`,
      valid: false,
    });
});

it("has no field without exactly one monthly line", () => {
  const lines = input.lines.filter((l) => l.id !== X.lines.voyage);
  expect(monthlySheet({ ...input, lines }, W.today, voyage)).toBeNull();
});
