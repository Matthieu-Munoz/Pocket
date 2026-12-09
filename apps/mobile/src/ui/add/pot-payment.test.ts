import type { Cents, Id, PendingTransfer, Transaction } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { bootstrapFixture, ids as X } from "@/data/test-fixtures";
import {
  potChipLabel,
  potChoices,
  potLine,
  potLocked,
  potLookup,
  potTone,
} from "./pot-payment";

const P = X.pots;
const NBSP = " ";

function pots(available: Partial<Record<Id, Cents>> = {}) {
  return bootstrapFixture().pots.map((p) => ({
    ...p,
    available: available[p.id] ?? p.balance - p.owedBack,
  }));
}

const billets = W.transactions.find((t) => t.paidFromPotId === P.voyage) as
  | Transaction
  | undefined;
const repay = W.pendingTransfers.find(
  (p) => p.kind === "potRepay",
) as PendingTransfer;

describe("the pot picker (add.md § Paid from a pot, step 1)", () => {
  it("lists the pots with what they can still cover, empty ones disabled", () => {
    const list = potChoices(pots({ [P.epargneGenerale]: 0 }), []);
    const voyage = list.find((c) => c.id === P.voyage);
    expect(voyage).toMatchObject({
      name: "Voyage",
      available: 162000,
      disabled: false,
      supporting: null,
    });
    const empty = list.find((c) => c.id === P.epargneGenerale);
    expect(empty).toMatchObject({
      available: 0,
      disabled: true,
      supporting: "La poche est vide",
    });
  });

  it("an edit counts the expense's own undone repay back in", () => {
    // Billets de train owes Voyage 180 €: editing it, Voyage can cover 1 800 €.
    const list = potChoices(pots(), W.pendingTransfers, billets?.id);
    expect(list.find((c) => c.id === P.voyage)?.available).toBe(180000);
  });
});

describe("the line under the amount (patterns § Paid from a pot)", () => {
  const lookup = potLookup(pots(), []);

  it("pencil, live as the amount changes: _250 € à reprendre de la poche Voyage_", () => {
    const line = potLine(lookup, P.voyage, 25000);
    expect(line?.tone).toBe("pencil");
    expect(line?.text).toBe(`250${NBSP}€ à reprendre de la poche Voyage`);
  });

  it("the shortfall is information, not an error", () => {
    const line = potLine(lookup, P.provision, 15000);
    expect(line?.tone).toBe("info");
    expect(line?.text).toBe(
      `La poche Provision assurance auto contient 116,68${NBSP}€. Les 33,32${NBSP}€ restants comptent dans ce mois.`,
    );
  });

  it("nothing with no amount or no pot", () => {
    expect(potLine(lookup, P.voyage, null)).toBeNull();
    expect(potLine(lookup, P.voyage, 0)).toBeNull();
    expect(potLine(lookup, null, 5000)).toBeNull();
  });
});

describe("the pot's avatar (pocket-components § Avatars, Pot)", () => {
  it("takes the color of the group its savings line sits in", () => {
    const data = bootstrapFixture();
    expect(potTone(P.voyage, data.lines, data.groups)).toBe("mimosa");
  });
  it("a pot no line feeds is a white object", () => {
    const data = bootstrapFixture();
    expect(potTone("nope" as Id, data.lines, data.groups)).toBe("object");
  });
});

describe("the option once set", () => {
  it("reads _Payé avec la poche Voyage_", () => {
    expect(potChipLabel("Voyage")).toBe("Payé avec la poche Voyage");
  });

  it("is locked once its repay is done (the pot can't change)", () => {
    const tx = billets as Transaction;
    expect(potLocked(tx, W.pendingTransfers)).toBe(false);
    const done = { ...repay, doneAt: "2026-12-09T10:00:00.000Z" };
    expect(potLocked(tx, [done])).toBe(true);
    // A deleted repay doesn't lock anything.
    expect(
      potLocked(tx, [{ ...done, deletedAt: "2026-12-09T11:00:00.000Z" }]),
    ).toBe(false);
    expect(potLocked(undefined, [done])).toBe(false);
  });
});
