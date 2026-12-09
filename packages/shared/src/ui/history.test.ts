// A transfer in a detail's _Historique_ (accounts.md § Account detail), on
// the seed: what both apps write on its two lines.
import { describe, expect, it } from "vitest";
import type { Id, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { leftoverMonths, transferHistoryText } from "./history";

const T = X.transactions;
const tx = (id: string): Transaction => {
  const found = W.transactions.find((t) => t.id === id);
  if (!found) throw new Error(`no transaction ${id}`);
  return found;
};
const names = { accounts: W.accounts, pots: W.pots, lines: W.lines };
const livret = { kind: "account", id: X.accounts.livretA } as const;
const courant = { kind: "account", id: X.accounts.compteCourant } as const;
const voyage = { kind: "pot", id: X.pots.voyage } as const;
const leftovers = leftoverMonths(W.pendingTransfers);

describe("leftoverMonths", () => {
  it("only a done leftover transfer counts as one", () => {
    expect(leftovers).toEqual({
      [T.virementResteNovembre]: "2026-11" as MonthKey,
    } satisfies Record<Id, MonthKey>);
  });
});

describe("transferHistoryText", () => {
  it("Livret A: the savings line it settles, or the leftover it moved", () => {
    const text = (id: string) =>
      transferHistoryText(tx(id), livret, names, leftovers);
    expect(text(T.virementResteNovembre)).toEqual({
      primary: "Virement depuis Compte courant",
      secondary: ["reste de novembre"],
    });
    expect(text(T.virementVoyage)).toEqual({
      primary: "Virement depuis Compte courant",
      secondary: ["Voyage"],
    });
    expect(text(T.virementEpargneGenerale)).toEqual({
      primary: "Virement depuis Compte courant",
      secondary: ["Épargne générale"],
    });
  });

  it("without its origin, names the pot it went into", () => {
    expect(
      transferHistoryText(tx(T.virementResteNovembre), livret, names).secondary,
    ).toEqual(["Voyage"]);
  });

  it("doesn't repeat the name the first line already says", () => {
    expect(
      transferHistoryText(tx(T.virementVoyage), courant, names, leftovers),
    ).toEqual({ primary: "Virement vers Voyage", secondary: [] });
    expect(
      transferHistoryText(
        tx(T.virementResteNovembre),
        courant,
        names,
        leftovers,
      ).secondary,
    ).toEqual(["reste de novembre"]);
  });

  it("on the pot itself: the leftover, not its own name again", () => {
    expect(
      transferHistoryText(tx(T.virementResteNovembre), voyage, names, leftovers)
        .secondary,
    ).toEqual(["reste de novembre"]);
    expect(
      transferHistoryText(tx(T.virementVoyage), voyage, names, leftovers),
    ).toEqual({ primary: "Virement depuis Compte courant", secondary: [] });
  });

  it("keeps the description after it", () => {
    const own = { ...tx(T.virementVoyage), description: "Vacances" };
    expect(transferHistoryText(own, livret, names).secondary).toEqual([
      "Voyage",
      "Vacances",
    ]);
  });

  it("an unknown other side: _Virement_ alone", () => {
    const lost = {
      ...tx(T.virementResteNovembre),
      toPotId: null,
      toAccountId: "00000000-0000-7000-8000-000000000999" as Id,
    };
    expect(transferHistoryText(lost, courant, names).primary).toBe("Virement");
  });
});
