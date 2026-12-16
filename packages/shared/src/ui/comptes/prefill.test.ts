import { expect, it } from "vitest";
import { monthOf } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { planBundle } from "../../views/plan";
import { TestStore } from "../../views/testing";
import { savingsLinePrefill } from "./prefill";

const store = new TestStore(W, W.today);
const data = planBundle(store.state, {
  today: W.today,
  month: monthOf(W.today),
});
const request = { kind: "savings", pot: X.pots.voyage };
it("suggests the named savings pot in the savings group without setting an amount", () => {
  expect(savingsLinePrefill(data, request)).toEqual({
    kind: "savings",
    subscription: false,
    groupId: X.groups.epargne,
    potId: X.pots.voyage,
    name: "Voyage",
  });
});
it("never guesses a pot by name, or replaces an ordinary new line", () => {
  expect(savingsLinePrefill(data, { ...request, kind: undefined })).toBeNull();
  expect(savingsLinePrefill(data, { ...request, pot: "invalid" })).toBeNull();
  expect(savingsLinePrefill({ ...data, pots: [] }, request)).toBeNull();
  expect(savingsLinePrefill({ ...data, accounts: [] }, request)).toBeNull();
});
it("uses the first available group if Épargne was removed or renamed", () => {
  const groups = data.groups.filter((g) => g.id !== X.groups.epargne);
  expect(savingsLinePrefill({ ...data, groups }, request)?.groupId).toBe(
    groups[0]?.id,
  );
  expect(savingsLinePrefill({ ...data, groups: [] }, request)).toBeNull();
});
